<?php

namespace App\Http\Controllers;

use App\Models\TuuIntegration;
use GuzzleHttp\Client;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class TuuIntegrationController extends Controller
{
    protected Client $client;

    public function __construct()
    {
        $this->client = new Client([
            'timeout' => 15,
            'connect_timeout' => 5,
        ]);
    }

    public function createPaymentRequest(Request $request): JsonResponse
    {
        $integration = TuuIntegration::firstOrFail();

        $validated = $request->validate([
            'amount' => 'required|integer|min:1',
            'reference' => 'nullable|string|max:100',
        ]);

        $response = $this->client->request('POST', 'https://integrations.payment.haulmer.com/PaymentRequest/Create', [
            'headers' => [
                'X-API-KEY' => $integration->api_key,
                'accept' => 'application/json',
                'content-type' => 'application/json',
            ],
            'json' => [
                'posSerial' => $integration->pos_serial,
                'amount' => $validated['amount'],
                'reference' => $validated['reference'] ?? null,
            ],
        ]);

        return response()->json(json_decode($response->getBody()->getContents(), true));
    }

    public function getPaymentRequest(int $paymentId): JsonResponse
    {
        $integration = TuuIntegration::firstOrFail();

        $response = $this->client->request('GET', 'https://integrations.payment.haulmer.com/PaymentRequest/' . $paymentId, [
            'headers' => [
                'X-API-KEY' => $integration->api_key,
                'accept' => 'application/json',
            ],
        ]);

        return response()->json(json_decode($response->getBody()->getContents(), true));
    }
}
