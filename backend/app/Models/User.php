<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

#[Fillable(['name', 'email', 'password'])]
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable;

    public function hasFullAccess(): bool
    {
        return in_array($this->role, ['OWNER', 'SUPERADMIN', 'ADMIN'], true);
    }

    public function hasHoldingAccess(): bool
    {
        return $this->hasFullAccess() || $this->role === 'FINANCE_HOLDING';
    }

    public function canAccessOwnerDashboard(): bool
    {
        return in_array($this->role, ['OWNER', 'SUPERADMIN'], true);
    }

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'business_unit_id' => 'integer',
            'is_internal' => 'boolean',
            'is_active' => 'boolean',
        ];
    }
}
