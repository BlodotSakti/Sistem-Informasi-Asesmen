<?php

use Illuminate\Cookie\Middleware\EncryptCookies;
use Illuminate\Foundation\Http\Middleware\ValidateCsrfToken;
use Laravel\Sanctum\Http\Middleware\AuthenticateSession;
use Laravel\Sanctum\Sanctum;

return [

    /*
    |--------------------------------------------------------------------------
    | Stateful Domains
    |--------------------------------------------------------------------------
    */

    'stateful' => explode(',', env('SANCTUM_STATEFUL_DOMAINS', sprintf(
        '%s%s',
        'localhost,localhost:3000,127.0.0.1,127.0.0.1:8000,::1',
        Sanctum::currentApplicationUrlWithPort(),
    ))),

    /*
    |--------------------------------------------------------------------------
    | Sanctum Guards
    |--------------------------------------------------------------------------
    */

    'guard' => ['web'],

    /*
    |--------------------------------------------------------------------------
    | Expiration Minutes
    |--------------------------------------------------------------------------
    |
    | Dibiarkan null agar batas kedaluwarsa dikendalikan per-token melalui kolom
    | `expires_at` (sehingga perpanjangan otomatis saat ujian CBT dapat bekerja
    | melewati batas default 4 jam tanpa ditolak oleh pemeriksaan created_at).
    | Token lama yang tidak memiliki `expires_at` tetap dibatasi lewat callback
    | di AppServiceProvider menggunakan nilai `token_ttl` di bawah ini.
    |
    */

    'expiration' => null,

    /*
    |--------------------------------------------------------------------------
    | Default Token Lifetime (Minutes)
    |--------------------------------------------------------------------------
    |
    | Masa berlaku standar token login untuk semua role (default: 240 menit / 4 jam).
    |
    */

    'token_ttl' => (int) env('SANCTUM_TOKEN_TTL', 240),

    /*
    |--------------------------------------------------------------------------
    | HttpOnly Auth Cookie Name
    |--------------------------------------------------------------------------
    */

    'cookie_name' => env('SANCTUM_AUTH_COOKIE', 'sia_auth_token'),

    /*
    |--------------------------------------------------------------------------
    | Token Prefix
    |--------------------------------------------------------------------------
    */

    'token_prefix' => env('SANCTUM_TOKEN_PREFIX', ''),

    /*
    |--------------------------------------------------------------------------
    | Sanctum Middleware
    |--------------------------------------------------------------------------
    */

    'middleware' => [
        'authenticate_session' => AuthenticateSession::class,
        'encrypt_cookies' => EncryptCookies::class,
        'validate_csrf_token' => ValidateCsrfToken::class,
    ],

];
