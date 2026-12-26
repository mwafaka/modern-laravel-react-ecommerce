<?php

declare(strict_types=1);

namespace Tests;

use App\Models\User;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Http\UploadedFile;
use RuntimeException;

abstract class TestCase extends BaseTestCase
{
    /**
     * Simulate a first-party request from the SPA origin so Sanctum's stateful
     * middleware starts a session and enables cookie-based authentication.
     */
    protected function fromSpa(): static
    {
        return $this->withHeaders([
            'Origin' => 'http://localhost:5173',
            'Referer' => 'http://localhost:5173/',
        ]);
    }

    /**
     * Authenticate as a user through the web session guard. Guards are flushed
     * first so switching users within a single test does not reuse Sanctum's
     * cached request user from an earlier request.
     */
    protected function loginAs(User $user): static
    {
        $this->app['auth']->forgetGuards();

        return $this->actingAs($user, 'web');
    }

    /**
     * Valid checkout payload with overrides for negative and edge-case tests.
     *
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    protected function checkoutPayload(array $overrides = []): array
    {
        return array_merge([
            'shipping_name' => 'Maya Collins',
            'shipping_phone' => '+1 555 010 2040',
            'shipping_address_line1' => '48 Linden Street',
            'shipping_address_line2' => 'Apt 3B',
            'shipping_city' => 'Portland',
            'shipping_state' => 'OR',
            'shipping_postal_code' => '97205',
            'shipping_country' => 'US',
            'customer_note' => 'Leave with the front desk if I am out.',
            'payment_method' => 'cod',
        ], $overrides);
    }

    /**
     * Valid admin product create payload with overrides.
     *
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    protected function productPayload(int $categoryId, array $overrides = []): array
    {
        return array_merge([
            'category_id' => $categoryId,
            'name' => 'Aria Desk Lamp',
            'sku' => 'vey-lgt-001',
            'description' => 'A softly diffused task light for focused work.',
            'price_cents' => 12900,
            'compare_at_price_cents' => 15900,
            'stock_quantity' => 24,
        ], $overrides);
    }

    /**
     * Create a real image upload without requiring GD. PNGs are built with the
     * requested dimensions so dimension validation can be exercised; JPEG and
     * WebP use embedded 1x1 fixtures. Optional padding is appended after the
     * image bytes to exercise the upload size limit.
     */
    protected function fakeImageUpload(
        string $name = 'photo.png',
        int $width = 10,
        int $height = 10,
        string $mime = 'image/png',
        int $padBytes = 0,
    ): UploadedFile {
        $bytes = match ($mime) {
            'image/png' => $this->pngBytes($width, $height),
            'image/jpeg' => (string) base64_decode(
                '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD3+iiigD//2Q==',
                true,
            ),
            'image/webp' => (string) base64_decode(
                'UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA',
                true,
            ),
            default => '',
        };

        if ($padBytes > 0) {
            $bytes .= str_repeat("\0", $padBytes);
        }

        $path = tempnam(sys_get_temp_dir(), 'veyra-image-');

        if ($path === false) {
            throw new RuntimeException('Unable to create a temporary image file.');
        }

        file_put_contents($path, $bytes);

        return new UploadedFile($path, $name, $mime, null, true);
    }

    private function pngBytes(int $width, int $height): string
    {
        $signature = "\x89PNG\r\n\x1a\n";
        $header = pack('NNCCCCC', $width, $height, 8, 2, 0, 0, 0);

        // One filter byte followed by RGB pixels for each row.
        $row = "\x00".str_repeat("\x00", $width * 3);
        $raw = str_repeat($row, $height);
        $pixels = gzcompress($raw, 9);

        return $signature
            .$this->pngChunk('IHDR', $header)
            .$this->pngChunk('IDAT', $pixels === false ? '' : $pixels)
            .$this->pngChunk('IEND', '');
    }

    private function pngChunk(string $type, string $data): string
    {
        return pack('N', strlen($data)).$type.$data.pack('N', crc32($type.$data));
    }
}
