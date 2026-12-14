<?php

namespace Tests\Feature;

use App\Models\Pengguna;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class AdminBackupTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        // Gunakan fake disk 'local' agar sesuai dengan BackupController
        Storage::fake('local');
    }

    private function createAdminUser(): Pengguna
    {
        return Pengguna::factory()->create([
            'role' => 'admin',
        ]);
    }

    private function createGuruUser(): Pengguna
    {
        return Pengguna::factory()->create([
            'role' => 'guru',
        ]);
    }

    public function test_admin_can_view_backups(): void
    {
        $admin = $this->createAdminUser();
        $token = $admin->createToken('auth_token')->plainTextToken;

        $response = $this->withHeaders([
            'Authorization' => "Bearer $token",
        ])->getJson('/api/admin/backup');

        $response->assertStatus(200);
        $response->assertJsonIsArray();
    }

    public function test_non_admin_cannot_view_backups(): void
    {
        $guru = $this->createGuruUser();
        $token = $guru->createToken('auth_token')->plainTextToken;

        $response = $this->withHeaders([
            'Authorization' => "Bearer $token",
        ])->getJson('/api/admin/backup');

        // Middleware role:admin harus memblokir
        $response->assertStatus(403);
    }

    public function test_admin_can_run_db_backup(): void
    {
        $admin = $this->createAdminUser();
        $token = $admin->createToken('auth_token')->plainTextToken;

        $response = $this->withHeaders([
            'Authorization' => "Bearer $token",
        ])->postJson('/api/admin/backup/run');

        $response->assertStatus(200);
        $response->assertJson([
            'message' => 'Database Backup berhasil dibuat.',
        ]);

        $files = Storage::disk('local')->files('backups');
        $this->assertCount(1, $files);
        $this->assertStringEndsWith('.sql', $files[0]);
        $this->assertStringContainsString('-- Database Backup', Storage::disk('local')->get($files[0]));

        $this->assertDatabaseHas('log_aktivitas', [
            'id_pengguna_aktor' => $admin->id_pengguna,
            'tipe_aksi' => 'tambah',
        ]);
    }

    public function test_admin_can_run_full_backup(): void
    {
        $admin = $this->createAdminUser();
        $token = $admin->createToken('auth_token')->plainTextToken;

        $response = $this->withHeaders([
            'Authorization' => "Bearer $token",
        ])->postJson('/api/admin/backup/run-full');

        $response->assertStatus(200);
        $response->assertJson([
            'message' => 'Full Backup berhasil dibuat.',
        ]);

        $files = Storage::disk('local')->files('backups');
        $this->assertCount(1, $files);
        $this->assertStringEndsWith('.zip', $files[0]);

        $this->assertDatabaseHas('log_aktivitas', [
            'id_pengguna_aktor' => $admin->id_pengguna,
            'tipe_aksi' => 'tambah',
        ]);
    }

    public function test_admin_can_download_backup(): void
    {
        $admin = $this->createAdminUser();
        $token = $admin->createToken('auth_token')->plainTextToken;

        $disk = Storage::disk('local');
        $fileName = 'test-backup.zip';
        $path = 'backups/' . $fileName;

        $disk->put($path, 'dummy content');

        $response = $this->withHeaders([
            'Authorization' => "Bearer $token",
        ])->get('/api/admin/backup/download/' . $fileName);

        $response->assertStatus(200);
        $response->assertDownload($fileName);
    }

    public function test_admin_can_delete_backup(): void
    {
        $admin = $this->createAdminUser();
        $token = $admin->createToken('auth_token')->plainTextToken;

        $disk = Storage::disk('local');
        $fileName = 'test-backup.zip';
        $path = 'backups/' . $fileName;

        $disk->put($path, 'dummy content');
        $this->assertTrue($disk->exists($path));

        $response = $this->withHeaders([
            'Authorization' => "Bearer $token",
        ])->deleteJson('/api/admin/backup/' . $fileName);

        $response->assertStatus(200);
        $response->assertJson([
            'message' => 'File backup berhasil dihapus.',
        ]);

        $this->assertFalse($disk->exists($path));
        $this->assertDatabaseHas('log_aktivitas', [
            'id_pengguna_aktor' => $admin->id_pengguna,
            'tipe_aksi' => 'hapus',
        ]);
    }
}
