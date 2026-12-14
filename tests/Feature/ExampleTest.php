<?php

use App\Models\Tenant;
use App\Models\User;

test('guests are redirected to login from home', function () {
    $response = $this->get(route('home'));

    $response->assertRedirect(route('login'));
});

test('authenticated users are redirected from home to dashboard', function () {
    $tenant = Tenant::factory()->create(['slug' => 'tienda-test']);
    $user = User::factory()->create(['tenant_id' => $tenant->id]);

    $this->actingAs($user)
        ->get(route('home'))
        ->assertRedirect('/dashboard');
});
