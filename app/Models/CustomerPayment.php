<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;

class CustomerPayment extends Model
{
    use BelongsToTenant;

    protected $fillable = [
        'customer_id',
        'session_id',
        'user_id',
        'amount',
        'payment_method',
        'notes',
    ];

    public function customer()
    {
        return $this->belongsTo(Customer::class);
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }
}
