<?php
// Subir a proyecto2/ y abrir https://www.tecnoweb.org.bo/inf513/grupo13sc/proyecto2/info.php — BORRAR después.
header('Content-Type: text/plain; charset=utf-8');
echo 'PHP ' . PHP_VERSION . "\n";
foreach (['pdo_pgsql', 'mbstring', 'openssl', 'curl', 'fileinfo', 'tokenizer', 'xml', 'ctype', 'bcmath', 'gd'] as $e) {
    echo str_pad($e, 12) . (extension_loaded($e) ? 'si' : 'NO') . "\n";
}
echo 'mod_rewrite ' . (function_exists('apache_get_modules') ? (in_array('mod_rewrite', apache_get_modules()) ? 'si' : 'NO') : '?') . "\n";
echo 'Carpeta: ' . __DIR__ . "\n";
