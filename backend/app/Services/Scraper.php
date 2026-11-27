<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use RuntimeException;

/**
 * Scraping (el mismo del Proyecto 1, Scraper.java, pasado a PHP):
 * - leerMetricas: lee los contadores públicos que la red incrusta en el HTML de una publicación.
 * - buscarPaginas: busca "palabra site:red.com" en DuckDuckGo y devuelve las páginas encontradas.
 *   DuckDuckGo bloquea tras varias búsquedas seguidas (responde 202 con su página "anomaly"): entonces se usa Brave Search.
 *
 * ponytail: depende del HTML de cada red; si cambian sus claves, actualizar las listas de abajo.
 * Para producción, reemplazar por las APIs oficiales de cada red (Graph API, YouTube Data API...).
 */
class Scraper
{
    private const AGENTE = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

    // Nombres que usan TikTok, Instagram, Facebook y YouTube en el JSON incrustado de la página
    private const VISTAS = ['playCount', 'play_count', 'video_view_count', 'viewCount', 'view_count'];
    private const REACCIONES = ['diggCount', 'like_count', 'likeCount', 'reaction_count', 'edge_liked_by'];
    private const COMENTARIOS = ['commentCount', 'comment_count', 'edge_media_to_comment'];
    private const COMPARTIDOS = ['shareCount', 'share_count', 'reshare_count'];

    /** Redes donde se buscan páginas: nombre => dominio */
    public const REDES = ['Facebook' => 'facebook.com', 'Instagram' => 'instagram.com', 'TikTok' => 'tiktok.com', 'YouTube' => 'youtube.com'];

    public function descargar(string $url): string
    {
        $res = Http::withHeaders(['User-Agent' => self::AGENTE, 'Accept-Language' => 'es-ES,es;q=0.9,en;q=0.8',
            'Accept' => 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'])
            ->timeout(20)->connectTimeout(10)
            ->retry(2, 700, fn ($e) => $e instanceof \Illuminate\Http\Client\ConnectionException || ($e->response?->serverError() ?? false), false)   // 1 reintento si el sitio falla un momento
            ->get($url);
        if ($res->status() >= 400 || $res->status() === 202) {   // 202 = DuckDuckGo pide verificar que no es un robot
            throw new RuntimeException("HTTP {$res->status()} en $url");
        }

        return $res->body();
    }

    /** ['vistas', 'reacciones', 'comentarios', 'compartidos'] o null si la página no muestra ninguno. */
    public function leerMetricas(string $html): ?array
    {
        $m = [
            'vistas' => $this->buscar($html, self::VISTAS),
            'reacciones' => $this->buscar($html, self::REACCIONES),
            'comentarios' => $this->buscar($html, self::COMENTARIOS),
            'compartidos' => $this->buscar($html, self::COMPARTIDOS),
        ];
        if (max($m) < 0) {
            return null;
        }

        return array_map(fn ($v) => max($v, 0), $m);
    }

    /** Primer número asociado a alguna de las claves: "clave":123, "clave":"123" o "clave":{"count":123}. */
    private function buscar(string $html, array $claves): int
    {
        foreach ($claves as $clave) {
            if (preg_match('/"'.preg_quote($clave, '/').'"\s*:\s*(?:\{\s*"count"\s*:\s*)?"?(\d+)/', $html, $m)) {
                return (int) $m[1];
            }
        }

        return -1;
    }

    /**
     * Busca la palabra en las 4 redes con UNA sola consulta ("palabra" site:facebook.com OR site:instagram.com ...)
     * y devuelve las páginas agrupadas por red: ['Facebook' => [...], 'Instagram' => [...], ...].
     * Orden de buscadores: Brave Search API (si hay BRAVE_SEARCH_KEY, no bloquea) → Yahoo → DuckDuckGo → Brave Search web.
     * Lanza una excepción con los motivos si ninguno respondió (los buscadores cortan tras muchas consultas seguidas).
     */
    public function buscarPaginas(string $palabra): array
    {
        $sitios = implode(' OR ', array_map(fn ($d) => "site:$d", self::REDES));
        $consulta = "\"$palabra\" ($sitios)";
        $q = urlencode($consulta);
        $motivos = [];

        $buscadores = [];
        if ($clave = config('services.brave_search.key')) {
            $buscadores['Brave Search API'] = fn () => $this->resultadosApiBrave($consulta, $clave);
        }
        $buscadores['Yahoo'] = fn () => $this->leerResultadosYahoo($this->descargar("https://search.yahoo.com/search?p=$q&n=30"));
        $buscadores['DuckDuckGo'] = function () use ($q) {
            $html = $this->descargar("https://html.duckduckgo.com/html/?q=$q");
            if (str_contains($html, 'anomaly')) {
                throw new RuntimeException('pidió verificar que no es un robot');
            }

            return $this->leerResultados($html);
        };
        $buscadores['Brave Search'] = fn () => $this->leerResultadosBrave($this->descargar("https://search.brave.com/search?q=$q"));

        foreach ($buscadores as $nombre => $buscar) {
            try {
                $resultados = $buscar();
                $porRed = [];
                foreach (self::REDES as $red => $dominio) {
                    $porRed[$red] = $this->agrupar($resultados, $dominio);
                }

                if ($resultados === []) {
                    throw new RuntimeException('no devolvió resultados legibles');
                }

                return $porRed + ['_buscador' => $nombre];
            } catch (\Throwable $e) {
                $m = $e->getMessage();
                $motivos[] = "$nombre: ".match (true) {
                    str_contains($m, 'HTTP 429') => 'demasiadas consultas, espere unos minutos',
                    str_contains($m, 'HTTP 202') || str_contains($m, 'robot') => 'pidió verificar que no es un robot',
                    (bool) preg_match('/HTTP (\d+)/', $m, $c) => "no respondió (código {$c[1]})",
                    str_contains($m, 'legibles') => 'no devolvió resultados legibles',
                    default => 'sin conexión',
                };
            }
        }
        throw new RuntimeException(implode(' · ', $motivos));
    }

    /** Brave Search API oficial (clave gratuita en https://brave.com/search/api/): JSON, sin bloqueos. */
    private function resultadosApiBrave(string $consulta, string $clave): array
    {
        $res = Http::withHeaders(['X-Subscription-Token' => $clave, 'Accept' => 'application/json'])->timeout(20)
            ->get('https://api.search.brave.com/res/v1/web/search', ['q' => $consulta, 'count' => 20, 'search_lang' => 'es']);
        if ($res->failed()) {
            throw new RuntimeException("HTTP {$res->status()}");
        }

        return array_map(fn ($r) => [$r['url'] ?? '', $this->limpiar($r['title'] ?? ''), $this->limpiar($r['description'] ?? '')], $res->json('web.results') ?? []);
    }

    /** Resultados de DuckDuckGo: [[url, titulo, descripcion], ...] */
    public function leerResultados(string $html): array
    {
        preg_match_all('/class="result__a" href="([^"]+)"[^>]*>(.*?)<\/a>(?:.*?class="result__snippet"[^>]*>(.*?)<\/a>)?/s', $html, $res, PREG_SET_ORDER);

        return array_map(fn ($r) => [$this->enlaceReal($r[1]), $this->limpiar($r[2]), $this->limpiar($r[3] ?? '')], $res);
    }

    /**
     * Resultados de Yahoo: cada uno es un bloque "dd algo" con el enlace envuelto (…/RU=<url codificada>/RK=…),
     * el título en <h3>, la descripción en compText y, a veces, datos como "Followers: 3K".
     */
    public function leerResultadosYahoo(string $html): array
    {
        $bloques = preg_split('/<div class="dd (?:fst |lst )?algo/', $html);   // el primero y el último llevan "fst"/"lst"
        array_shift($bloques);
        $res = [];
        foreach ($bloques as $b) {
            if (! preg_match('#/RU=([^/"]+)/R[KS]=#', $b, $u)) {
                continue;
            }
            preg_match('/<h3[^>]*>(.*?)<\/h3>/s', $b, $t);
            preg_match('/class="compText[^"]*"[^>]*>(.*?)<\/div>/s', $b, $d);
            preg_match('/class="grp grp-talgo-facts[^"]*"[^>]*>(.*?)<\/div>/s', $b, $f);
            $res[] = [urldecode($u[1]), $this->limpiar($t[1] ?? ''), trim($this->limpiar($d[1] ?? '').' '.$this->limpiar($f[1] ?? ''))];
        }

        return $res;
    }

    /** Resultados de Brave Search: cada uno es un bloque data-type="web" con el enlace, el título y la descripción. */
    public function leerResultadosBrave(string $html): array
    {
        $bloques = preg_split('/<div class="snippet [^"]*" data-pos="\d+" data-type="web"/', $html);
        array_shift($bloques);
        $res = [];
        foreach ($bloques as $b) {
            if (! preg_match('/<a href="([^"]+)"/', $b, $a)) {
                continue;
            }
            preg_match('/class="title[^"]*"[^>]*>(.*?)<\/div>/s', $b, $t);
            preg_match('/class="(?:snippet-description|content)[^"]*"[^>]*>(.*?)<\/div>/s', $b, $d);
            $res[] = [html_entity_decode($a[1]), $this->limpiar($t[1] ?? ''), $this->limpiar($d[1] ?? '')];
        }

        return $res;
    }

    /** Partes de la dirección que no son un perfil (publicaciones, búsquedas, ayuda...). */
    private const NO_PERFIL = ['watch', 'reel', 'reels', 'p', 'tv', 'explore', 'hashtag', 'share', 'sharer', 'photo', 'photos', 'photo.php',
        'video', 'videos', 'story.php', 'permalink.php', 'search', 'login', 'tag', 'tags', 'music', 'discover', 'shorts', 'results',
        'playlist', 'events', 'help', 'policies', 'legal', 'about', 'privacy', 'stories', 'marketplace', 'gaming', 'live', 'feed'];

    /**
     * De cada resultado se queda con la página (perfil) a la que pertenece: facebook.com/canal11tvu/videos/123 -> facebook.com/canal11tvu.
     * Así se guarda una fila por página y no una por cada video o publicación.
     */
    private function agrupar(array $resultados, string $dominio): array
    {
        $paginas = [];
        foreach ($resultados as [$url, $titulo, $descripcion]) {
            $norm = self::normalizar($url);
            if (! str_starts_with($norm, "$dominio/")) {
                continue;
            }
            $partes = explode('/', substr($norm, strlen($dominio) + 1));
            if ($dominio === 'facebook.com' && $partes[0] === 'watch' && isset($partes[1]) && $partes[1] !== '') {
                array_shift($partes);   // facebook.com/watch/Canal11TVU = los videos de la página Canal11TVU
            }
            $n = in_array($partes[0], ['channel', 'c', 'user', 'groups', 'people'], true) ? 2 : 1;   // youtube.com/channel/ID, facebook.com/groups/x
            if ($partes[0] === '' || in_array($partes[0], self::NO_PERFIL, true) || count($partes) < $n) {
                continue;
            }
            $raiz = "$dominio/".implode('/', array_slice($partes, 0, $n));
            $nombre = trim(preg_replace('/\s*[|·•-]\s*(Facebook|Instagram|TikTok|YouTube).*$/iu', '', $titulo)) ?: $raiz;
            $seguidores = self::seguidores("$titulo $descripcion");
            if (! isset($paginas[$raiz])) {
                $paginas[$raiz] = ['nombre' => mb_substr($nombre, 0, 255), 'url' => "https://$raiz", 'seguidores' => $seguidores];
            } else {
                $paginas[$raiz]['seguidores'] = max($paginas[$raiz]['seguidores'], $seguidores);
            }
        }

        return array_values($paginas);
    }

    /** DuckDuckGo envuelve los enlaces: //duckduckgo.com/l/?uddg=<url codificada>&rut=... */
    private function enlaceReal(string $href): string
    {
        $href = str_replace('&amp;', '&', $href);
        if (($i = strpos($href, 'uddg=')) !== false) {
            $fin = strpos($href, '&', $i);

            return urldecode(substr($href, $i + 5, $fin === false ? null : $fin - $i - 5));
        }

        return str_starts_with($href, '//') ? "https:$href" : $href;
    }

    /** Para comparar enlaces: sin http(s), www., m., parámetros ni barra final; en minúsculas. */
    public static function normalizar(string $url): string
    {
        // también quita subdominios de idioma: es-la.facebook.com, es.linkedin.com...
        $u = preg_replace(['/^https?:\/\//', '/^(www\.|m\.|web\.|mobile\.|[a-z]{2}(-[a-z]{2})?\.(?=[a-z0-9-]+\.[a-z]+\/))/', '/[?#].*$/'], '', strtolower(trim($url)));

        return rtrim($u, '/');
    }

    /** "12,5 mil seguidores" → 12500, "3.4K followers" → 3400, "1.234 seguidores" → 1234. 0 si no aparece. */
    public static function seguidores(string $texto): int
    {
        // "12,5 mil seguidores" (número antes) o "Followers: 3K" (número después, como lo muestra Yahoo)
        if (preg_match('/(\d[\d.,]*)\s*(k|m|mil)?\s*(seguidores|followers|suscriptores|subscribers|me gusta|likes)/i', $texto, $m)) {
            [$numero, $sufijo] = [$m[1], $m[2] ?? ''];
        } elseif (preg_match('/(seguidores|followers|suscriptores|subscribers)\s*:?\s*(\d[\d.,]*)\s*(k|m|mil)?\b/i', $texto, $m)) {
            [$numero, $sufijo] = [$m[2], $m[3] ?? ''];
        } else {
            return 0;
        }
        $numero = rtrim($numero, '.,');
        $sufijo = strtolower($sufijo);
        if ($sufijo === '') {
            return (int) preg_replace('/[.,]/', '', $numero);   // sin sufijo, los separadores son de miles
        }
        // con sufijo, el último separador es el decimal: "12,5" y "3.4" → 12.5 y 3.4
        $n = str_replace(',', '.', $numero);
        if (($ultimo = strrpos($n, '.')) !== false) {
            $n = str_replace('.', '', substr($n, 0, $ultimo)).substr($n, $ultimo);
        }

        return (int) round((float) $n * ($sufijo === 'm' ? 1_000_000 : 1_000));
    }

    private function limpiar(string $html): string
    {
        return trim(html_entity_decode(strip_tags($html), ENT_QUOTES | ENT_HTML5));
    }
}
