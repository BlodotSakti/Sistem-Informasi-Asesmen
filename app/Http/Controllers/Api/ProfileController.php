<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\LogAktivitas;
use App\Models\Pengguna;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;

class ProfileController extends Controller
{
    public function update(Request $request): JsonResponse
    {
        /** @var Pengguna $user */
        $user = $request->user();

        $rules = [
            'current_password' => ['required_with:password', 'nullable', 'current_password'],
            'password' => ['nullable', 'string', 'min:8', 'confirmed'],
        ];

        if ($user->role === 'admin') {
            $rules['username'] = [
                'required',
                'string',
                Rule::unique('pengguna', 'username')->ignore($user->id_pengguna, 'id_pengguna'),
            ];
        }

        $data = $request->validate($rules);

        if ($user->role === 'admin' && isset($data['username'])) {
            $user->username = $data['username'];
        }

        $passwordChanged = ! empty($data['password']);
        if ($passwordChanged) {
            $user->password = Hash::make($data['password']);
        }

        $user->save();

        if ($passwordChanged) {
            $currentTokenId = $user->currentAccessToken()?->id;

            // Cabut seluruh token perangkat lain agar sesi lain tidak lagi bisa mengakses akun
            if ($currentTokenId) {
                $user->tokens()->where('id', '!=', $currentTokenId)->delete();
            } else {
                $user->tokens()->delete();
            }

            try {
                LogAktivitas::create([
                    'id_pengguna_aktor' => $user->id_pengguna,
                    'tipe_aksi' => 'keamanan',
                    'deskripsi' => sprintf(
                        'Mengubah password akun (%s) dari IP %s — sesi perangkat lain dicabut.',
                        $user->role,
                        $request->ip() ?: '-'
                    ),
                ]);
            } catch (\Throwable) {
                // Jangan gagalkan update profil jika logging terkendala
            }
        }

        return response()->json([
            'message' => $passwordChanged
                ? 'Password berhasil diperbarui dan sesi perangkat lain telah dicabut.'
                : 'Kredensial akun berhasil diperbarui.',
        ]);
    }
}
