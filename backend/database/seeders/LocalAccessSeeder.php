<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use RuntimeException;

class LocalAccessSeeder extends Seeder
{
    public function run(): void
    {
        if (! app()->environment('local', 'testing')) {
            throw new RuntimeException('LocalAccessSeeder is available only in local and testing environments.');
        }

        $ownerPassword = $this->password('BANGKIT_OWNER_PASSWORD', 'Password for Owner and Superadmin');
        $adminPassword = $this->password('BANGKIT_ADMIN_PASSWORD', 'Password for Admin');

        DB::transaction(function () use ($ownerPassword, $adminPassword): void {
            foreach ([
                ['owner@bangkit.example', 'Owner', 'OWNER', $ownerPassword],
                ['superadmin@bangkit.example', 'Superadmin', 'SUPERADMIN', $ownerPassword],
                ['admin@bangkit.example', 'Admin', 'ADMIN', $adminPassword],
            ] as [$email, $name, $role, $password]) {
                $user = User::query()->where('email', $email)->lockForUpdate()->first()
                    ?? new User(['email' => $email, 'name' => $name]);

                if ($user->exists && ($user->role !== $role || $user->business_unit_id !== null)) {
                    throw new RuntimeException("Account {$email} already exists with a different role or business unit.");
                }

                $user->forceFill(['role' => $role, 'is_active' => true]);
                if (! $user->exists || ! Hash::check($password, $user->password)) {
                    $user->password = $password;
                    $user->remember_token = null;
                }
                $user->save();
            }
        });
    }

    private function password(string $variable, string $prompt): string
    {
        $password = getenv($variable) ?: $this->command?->secret($prompt);

        if (! is_string($password) || $password === '') {
            throw new RuntimeException("Set {$variable} or enter the password when prompted.");
        }

        return $password;
    }
}
