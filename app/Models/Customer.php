<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class Customer extends Model
{
    use BelongsToTenant, SoftDeletes;

    protected $fillable = [
        'name',
        'rut',
        'phone',
        'email',
        'credit_limit',
        'balance',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
        ];
    }

    public function payments()
    {
        return $this->hasMany(CustomerPayment::class);
    }

    public function orders()
    {
        return $this->hasMany(SaleOrder::class);
    }
}
