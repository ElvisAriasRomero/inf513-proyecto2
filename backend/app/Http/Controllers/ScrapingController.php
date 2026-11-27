<?php

namespace App\Http\Controllers;

use App\Models\CuentaRedSocial;
use App\Models\Pauta;
use App\Services\Scraper;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** Scraping: captura de métricas de las publicaciones y detección de páginas que se hacen pasar por el canal. */
class ScrapingController extends Controller
{
    public function __construct(private Scraper $scraper) {}

    // ---------- Métricas ----------

    /** Entra al enlace de la publicación y guarda las cifras públicas (vistas, reacciones, comentarios, compartidos). */
    public function capturar(Pauta $pauta)
    {
        if ($pauta->estado !== 'publicada' || ! $pauta->url_publicacion) {
            throw ValidationException::withMessages(['pauta' => 'Solo se capturan métricas de pautas publicadas con su enlace.']);
        }
        $metrica = self::capturarPauta($this->scraper, $pauta);
        if (! $metrica) {
            throw ValidationException::withMessages(['pauta' => 'La red no mostró las cifras públicamente (pide iniciar sesión o cambió su página). Regístrelas a mano.']);
        }

        return response()->json($metrica, 201);
    }

    /** Usado por el botón y por el comando programado "scraping:metricas". Devuelve la métrica guardada o null. */
    public static function capturarPauta(Scraper $scraper, Pauta $pauta)
    {
        try {
            $cifras = $scraper->leerMetricas($scraper->descargar($pauta->url_publicacion));
        } catch (\Throwable) {
            return null;   // la red no respondió o bloqueó la consulta
        }

        return $cifras ? $pauta->metricas()->create($cifras) : null;
    }

    // ---------- Páginas sospechosas ----------

    public function paginas(Request $request)
    {
        return DB::table('paginas_detectadas as p')->leftJoin('usuarios as u', 'u.id', '=', 'p.revisado_por')
            ->select('p.*', DB::raw("u.nombres || ' ' || u.apellidos as revisor"))
            ->when($request->query('estado'), fn ($q, $e) => $q->where('p.estado', $e))
            ->when($request->query('red_social'), fn ($q, $r) => $q->where('p.red_social', $r))
            ->orderByRaw("p.estado = 'detectada' desc")->orderByDesc('p.seguidores')->orderByDesc('p.id')
            ->paginate(15);
    }

    /** Busca la palabra en Facebook, Instagram, TikTok y YouTube (una sola consulta al buscador) y guarda lo que no es una cuenta oficial. */
    public function buscar(Request $request)
    {
        $datos = $request->validate(['palabra' => ['required', 'string', 'min:3', 'max:80']]);
        try {
            $porRed = $this->scraper->buscarPaginas($datos['palabra']);
        } catch (\Throwable $e) {
            throw ValidationException::withMessages(['palabra' => 'Los buscadores no respondieron ahora ('.$e->getMessage().'). Intente en unos minutos.']);
        }
        $buscador = $porRed['_buscador'];
        unset($porRed['_buscador']);

        $propias = CuentaRedSocial::pluck('url')->map(fn ($u) => Scraper::normalizar($u))->all();
        $encontradas = $oficiales = $nuevas = 0;
        foreach ($porRed as $red => $paginas) {
            foreach ($paginas as $p) {
                $encontradas++;
                if ($this->esPropia(Scraper::normalizar($p['url']), $propias)) {
                    $oficiales++;
                    continue;
                }
                $nuevas += DB::table('paginas_detectadas')->insertOrIgnore([
                    'red_social' => $red, 'nombre_pagina' => $p['nombre'] ?: $p['url'], 'url' => $p['url'], 'palabra_clave' => $datos['palabra'],
                    'seguidores' => $p['seguidores'], 'created_at' => now(), 'updated_at' => now(),
                ]);
            }
        }

        return [
            'buscador' => $buscador,
            'encontradas' => $encontradas,
            'oficiales' => $oficiales,
            'nuevas' => $nuevas,
            'pendientes' => DB::table('paginas_detectadas')->where('estado', 'detectada')->count(),
        ];
    }

    /** Registro manual de una página que alguien reportó. */
    public function guardar(Request $request)
    {
        $datos = $request->validate([
            'red_social' => ['required', Rule::in(array_keys(Scraper::REDES))],
            'nombre_pagina' => ['required', 'string', 'max:255'],
            'url' => ['required', 'url:https', 'max:500'],
            'palabra_clave' => ['required', 'string', 'max:80'],
            'seguidores' => ['nullable', 'integer', 'min:0'],
        ]);
        $datos['url'] = 'https://'.Scraper::normalizar($datos['url']);
        $datos['seguidores'] ??= 0;
        if (DB::table('paginas_detectadas')->where('url', $datos['url'])->exists()) {
            throw ValidationException::withMessages(['url' => 'Esa página ya estaba registrada.']);
        }
        $id = DB::table('paginas_detectadas')->insertGetId($datos + ['created_at' => now(), 'updated_at' => now()]);

        return response()->json(DB::table('paginas_detectadas')->find($id), 201);
    }

    public function revisar(Request $request, int $pagina, string $estado)
    {
        $filas = DB::table('paginas_detectadas')->where('id', $pagina)->where('estado', 'detectada')
            ->update(['estado' => $estado, 'revisado_por' => $request->user()->id, 'updated_at' => now()]);
        if (! $filas) {
            throw ValidationException::withMessages(['pagina' => 'La página no existe o ya fue revisada.']);
        }

        return ['message' => $estado === 'denunciada' ? 'Página marcada como denunciada.' : 'Página descartada.'];
    }

    /** La cuenta oficial misma o cualquier publicación dentro de ella. */
    private function esPropia(string $url, array $propias): bool
    {
        foreach ($propias as $p) {
            if ($url === $p || str_starts_with($url, "$p/")) {
                return true;
            }
        }

        return false;
    }
}
