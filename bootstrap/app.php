<?php

use App\Http\Middleware\EnsureTenantRole;
use App\Http\Middleware\HandleAppearance;
use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\SetTenantMiddleware;
use App\Http\Middleware\SuperAdminMiddleware;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Middleware\AddLinkHeadersForPreloadedAssets;
use Illuminate\Routing\Middleware\SubstituteBindings;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->encryptCookies(except: ['appearance', 'sidebar_state']);

        $middleware->redirectTo(
            guests: '/login',
            users: '/dashboard',
        );

        $middleware->web(append: [
            HandleAppearance::class,
            HandleInertiaRequests::class,
            AddLinkHeadersForPreloadedAssets::class,
        ]);

        $middleware->alias([
            'tenant' => SetTenantMiddleware::class,
            'super-admin' => SuperAdminMiddleware::class,
            'role' => EnsureTenantRole::class,
        ]);

        $middleware->prependToPriorityList(
            SubstituteBindings::class,
            SetTenantMiddleware::class,
        );

        $middleware->appendToPriorityList(
            SubstituteBindings::class,
            HandleInertiaRequests::class,
        );
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        //
    })->create();
