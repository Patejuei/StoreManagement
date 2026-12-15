<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;

class ProductHistory extends Model
{
    use BelongsToTenant;

    protected $table = 'product_history';

    protected $fillable = [
        'product_id',
        'previous_stock',
        'quantity_change',
        'stock',
        'movement_type',
        'price',
        'details',
    ];

    protected function casts(): array
    {
        return [
            'previous_stock' => 'float',
            'quantity_change' => 'float',
            'stock' => 'float',
        ];
    }

    public function product()
    {
        return $this->belongsTo(Product::class)->withTrashed();
    }
}
