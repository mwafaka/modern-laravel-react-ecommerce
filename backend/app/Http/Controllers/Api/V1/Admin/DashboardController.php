<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\DashboardRequest;
use App\Services\Dashboard\DashboardService;
use Illuminate\Http\JsonResponse;

final class DashboardController extends Controller
{
    public function __invoke(DashboardRequest $request, DashboardService $service): JsonResponse
    {
        return response()->json([
            'data' => $service->metrics($request->integer('period', 30)),
        ]);
    }
}
