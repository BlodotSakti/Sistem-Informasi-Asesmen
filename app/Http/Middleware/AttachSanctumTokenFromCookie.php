<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Symfony\Component\HttpFoundation\Response;

class AttachSanctumTokenFromCookie
{
    /**
     * Baca token Sanctum dari cookie HttpOnly terenkripsi jika header Authorization
     * belum tersedia, disertai pengecekan same-origin / CSRF untuk mutating requests.
     */
    public function handle(Request $request, Closure $next): Response
    {
        $bearer = $request->bearerToken();
        $hasValidBearer = is_string($bearer)
            && trim($bearer) !== ''
            && ! in_array(strtolower(trim($bearer)), ['null', 'undefined'], true);

        if (! $hasValidBearer) {
            $cookieName = (string) config('sanctum.cookie_name', 'sia_auth_token');
            $encryptedToken = $request->cookie($cookieName);

            if (is_string($encryptedToken) && $encryptedToken !== '') {
                if (! in_array($request->method(), ['GET', 'HEAD', 'OPTIONS'], true)) {
                    if (! $this->passesCsrfChecks($request)) {
                        return response()->json([
                            'message' => 'Permintaan ditolak karena asal permintaan tidak valid.',
                        ], 403);
                    }
                }

                try {
                    $plainToken = Crypt::decryptString($encryptedToken);
                    if ($plainToken !== '') {
                        $request->headers->set('Authorization', 'Bearer ' . $plainToken);
                    }
                } catch (DecryptException) {
                    // Cookie rusak atau kunci berubah; hapus header palsu agar ditolak dengan 401
                    $request->headers->remove('Authorization');
                }
            } elseif ($bearer !== null) {
                $request->headers->remove('Authorization');
            }
        }

        return $next($request);
    }

    /**
     * Proteksi CSRF untuk request state-changing yang terautentikasi via cookie HttpOnly:
     * 1. Host pada Origin / Referer (jika dikirim browser) harus cocok dengan host aplikasi.
     * 2. Request harus menyertakan header non-simple (X-Requested-With, Accept JSON, atau X-CSRF-TOKEN)
     *    yang tidak bisa disisipkan oleh form HTML lintas-origin.
     */
    protected function passesCsrfChecks(Request $request): bool
    {
        $expectedHost = strtolower($request->getHost());

        $origin = $request->headers->get('Origin');
        if (is_string($origin) && $origin !== '') {
            $originHost = strtolower((string) parse_url($origin, PHP_URL_HOST));
            if ($originHost === '' || $originHost !== $expectedHost) {
                return false;
            }
        } else {
            $referer = $request->headers->get('Referer');
            if (is_string($referer) && $referer !== '') {
                $refererHost = strtolower((string) parse_url($referer, PHP_URL_HOST));
                if ($refererHost === '' || $refererHost !== $expectedHost) {
                    return false;
                }
            }
        }

        $isAjax = strtolower((string) $request->headers->get('X-Requested-With')) === 'xmlhttprequest';
        $hasCsrfHeader = filled($request->headers->get('X-CSRF-TOKEN')) || filled($request->headers->get('X-XSRF-TOKEN'));

        return $isAjax || $hasCsrfHeader || $request->expectsJson();
    }
}
