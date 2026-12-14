<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;

class SaleOrder extends Model
{
    use BelongsToTenant;

    protected $fillable = [
        'session_id',
        'user_id',
        'customer_id',
        'receipt_number',
        'subtotal',
        'discount_total',
        'total',
        'status',
        'cancelled_at',
        'cancelled_by',
        'cancellation_reason',
        'sale_date',
    ];

    protected function casts(): array
    {
        return [
            'cancelled_at' => 'datetime',
            'sale_date' => 'datetime',
        ];
    }

    public function session()
    {
        return $this->belongsTo(SaleSession::class, 'session_id');
    }

    public function user()
    {
        return $this->belongsTo(User::class)->withTrashed();
    }

    public function customer()
    {
        return $this->belongsTo(Customer::class)->withTrashed();
    }

    public function cancelledBy()
    {
        return $this->belongsTo(User::class, 'cancelled_by')->withTrashed();
    }

    public function items()
    {
        return $this->hasMany(SaleItem::class);
    }

    public function payments()
    {
        return $this->hasMany(SalePayment::class);
    }
}
