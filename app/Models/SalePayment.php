<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;

class SalePayment extends Model
{
    use BelongsToTenant;

    protected $fillable = [
        'sale_order_id',
        'payment_method',
        'amount',
    ];

    public function order()
    {
        return $this->belongsTo(SaleOrder::class, 'sale_order_id');
    }
}
