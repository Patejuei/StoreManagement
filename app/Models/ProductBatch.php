<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;

class ProductBatch extends Model
{
    use BelongsToTenant;

    protected $fillable = [
        'product_id',
        'lot_number',
        'expiration_date',
        'quantity',
    ];

    protected function casts(): array
    {
        return [
            'expiration_date' => 'date',
            'quantity' => 'float',
        ];
    }

    public function product()
    {
        return $this->belongsTo(Product::class);
    }
}
