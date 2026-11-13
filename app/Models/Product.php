<?php

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;

class Product extends Model
{
    use BelongsToTenant;
    protected $fillable = [
        'name',
        'brand',
        'model',
        'category',
        'description',
        'price',
        'stock',
        'critical_stock',
        'sku',
        'image',
        'is_active',
    ];

    protected $casts = [
        'is_active' => 'boolean',
    ];

    protected $appends = ['image_url'];

    public function getImageUrlAttribute(): ?string
    {
        if (!$this->image) {
            return null;
        }

        if (str_starts_with($this->image, 'http://') || str_starts_with($this->image, 'https://')) {
            return $this->image;
        }

        return asset('storage/' . ltrim($this->image, '/'));
    }

    public function history()
    {
        return $this->hasMany(ProductHistory::class);
    }

    public function saleRules()
    {
        return $this->hasMany(ProductSaleRule::class, 'product_id', 'id');
    }

    public function sales()
    {
        return $this->hasMany(Sale::class);
    }

    public function suppliers()
    {
        return $this->belongsToMany(Supplier::class, 'product_supplier')
            ->withPivot('last_cost')
            ->withTimestamps();
    }

    public function purchaseItems()
    {
        return $this->hasMany(PurchaseItem::class);
    }
}
