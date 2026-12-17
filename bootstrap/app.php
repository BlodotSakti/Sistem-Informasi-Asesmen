<?php

use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;

/**
 * Konfigurasi Utama (Bootstrap) Aplikasi Laravel.
 * Mengatur pendaftaran file routing (API, Web, Console) serta lapisan middleware keamanan.
 */
return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        api: __DIR__.'/../routes/api.php',       // Endpoint REST API untuk frontend React (/api/*)
        web: __DIR__.'/../routes/web.php',       // Route web SPA pembungkus React (app.blade.php)
        commands: __DIR__.'/../routes/console.php',
        health: '/up',                           // Endpoint cek status kesehatan server
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // Pasang middleware pembaca token Sanctum dari Cookie HttpOnly di awal setiap request API
        $middleware->prependToGroup('api', \App\Http\Middleware\AttachSanctumTokenFromCookie::class);

        // Alias middleware otorisasi untuk dipasang di routes/api.php
        $middleware->alias([
            'role' => \App\Http\Middleware\EnsureRole::class,             // Kontrol Akses Berbasis Peran (RBAC: admin/guru/siswa)
            'active' => \App\Http\Middleware\EnsureAccountActive::class,  // Blokir akun yang sudah diarsipkan (is_aktif = false)
        ]);

        // Percayai reverse proxy (seperti Render/Cloudflare) agar IP asli pengguna (X-Forwarded-For) terbaca akurat
        $middleware->trustProxies(at: '*');
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        //
    })->create();
