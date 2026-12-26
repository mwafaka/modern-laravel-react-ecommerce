<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Cart;

use App\Http\Controllers\Controller;
use App\Http\Requests\Cart\AddCartItemRequest;
use App\Http\Requests\Cart\UpdateCartItemRequest;
use App\Http\Resources\CartResource;
use App\Models\CartItem;
use App\Services\Cart\CartService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class CartController extends Controller
{
    public function index(Request $request, CartService $service): JsonResponse
    {
        $user = $this->authenticatedUser($request);

        return (new CartResource($service->view($user)))->response()->setStatusCode(200);
    }

    public function storeItem(AddCartItemRequest $request, CartService $service): JsonResponse
    {
        $user = $this->authenticatedUser($request);

        $cart = $service->addItem(
            user: $user,
            productId: $request->integer('product_id'),
            quantity: $request->integer('quantity'),
        );

        return (new CartResource($cart))->response()->setStatusCode(201);
    }

    public function updateItem(UpdateCartItemRequest $request, CartItem $cartItem, CartService $service): JsonResponse
    {
        $user = $this->authenticatedUser($request);
        $this->authorize('update', $cartItem);

        $cart = $service->updateItem($user, $cartItem, $request->integer('quantity'));

        return (new CartResource($cart))->response()->setStatusCode(200);
    }

    public function destroyItem(Request $request, CartItem $cartItem, CartService $service): JsonResponse
    {
        $user = $this->authenticatedUser($request);
        $this->authorize('delete', $cartItem);

        $cart = $service->removeItem($user, $cartItem);

        return (new CartResource($cart))->response()->setStatusCode(200);
    }
}
