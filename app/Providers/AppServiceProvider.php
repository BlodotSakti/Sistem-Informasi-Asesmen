<?php

namespace App\Providers;

use Illuminate\Support\Facades\URL;
use Illuminate\Support\ServiceProvider;
use Laravel\Sanctum\PersonalAccessToken;
use Laravel\Sanctum\Sanctum;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Pastikan semua asset (Vite JS/CSS), route, dan URL digenerate menggunakan HTTPS
        // saat aplikasi berjalan di server produksi seperti Render (reverse proxy SSL).
        if ($this->app->environment('production') || str_starts_with((string) config('app.url'), 'https://')) {
            URL::forceScheme('https');
        }

        // Batasi juga token lama yang belum memiliki expires_at agar tetap kedaluwarsa
        // sesuai token_ttl default (4 jam), sementara token baru mengikuti kolom expires_at
        // sehingga perpanjangan otomatis saat ujian CBT tetap bekerja.
        Sanctum::authenticateAccessTokensUsing(function (PersonalAccessToken $accessToken, bool $isValid): bool {
            if (! $isValid) {
                return false;
            }

            if ($accessToken->expires_at === null) {
                $defaultTtl = (int) config('sanctum.token_ttl', 240);
                if ($defaultTtl > 0 && $accessToken->created_at) {
                    return $accessToken->created_at->gt(now()->subMinutes($defaultTtl));
                }
            }

            return true;
        });
    }
}
