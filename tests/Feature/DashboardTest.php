<?php

use App\Models\Tenant;
use App\Models\User;

test('guests are redirected to the login page', function () {
    $tenant = Tenant::factory()->create(['slug' => 'tienda-test']);
    $response = $this->get(route('dashboard', ['tenant' => $tenant->slug]));
    $response->assertRedirect(route('login'));
});

test('authenticated users can visit the dashboard', function () {
    $tenant = Tenant::factory()->create(['slug' => 'tienda-test']);
    $user = User::factory()->create(['tenant_id' => $tenant->id]);
    $this->actingAs($user);

    $response = $this->get(route('dashboard', ['tenant' => $tenant->slug]));
    $response->assertOk();
});
