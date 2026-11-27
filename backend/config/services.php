<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Resend, Postmark, AWS, and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

    // Opcional: clave gratuita de https://brave.com/search/api/ para buscar páginas sospechosas sin bloqueos
    'brave_search' => ['key' => env('BRAVE_SEARCH_KEY')],

    'pagofacil' => [
        'url' => env('PAGOFACIL_BASE_URL', 'https://masterqr.pagofacil.com.bo/api/services/v2'),
        'token_service' => env('PAGOFACIL_TOKEN_SERVICE'),
        'token_secret' => env('PAGOFACIL_TOKEN_SECRET'),
        'metodo' => env('PAGOFACIL_METODO'),
        // PagoFácil necesita una URL pública; en local se usa una que solo responde (la consulta de cada 10 s confirma el pago)
        'callback_url' => env('PAGOFACIL_CALLBACK_URL') ?: 'https://postman-echo.com/post',
        // Modo prueba: al banco se le cobra 0.01 Bs, pero la cuota se marca pagada por su monto real
        'modo_prueba' => (bool) env('PAGOFACIL_MODO_PRUEBA', false),
    ],

];
