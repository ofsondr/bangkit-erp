<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('closed_periods', function (Blueprint $table) {
            $table->foreignId('business_unit_id')->constrained();
            $table->char('period', 7);
            $table->foreignId('closed_by')->constrained('users');
            $table->timestamp('closed_at');
            $table->string('notes', 500)->nullable();
            $table->primary(['business_unit_id', 'period']);
        });

        Schema::create('idempotency_keys', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('scope_unit_id')->default(0);
            $table->foreignId('user_id')->constrained('users');
            $table->string('method', 10);
            $table->string('path', 255);
            $table->string('key', 100);
            $table->char('request_hash', 64);
            $table->unsignedSmallInteger('status_code');
            $table->longText('response_body');
            $table->timestamp('created_at');

            $table->unique(['scope_unit_id', 'user_id', 'method', 'path', 'key'], 'idempotency_keys_scope_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('idempotency_keys');
        Schema::dropIfExists('closed_periods');
    }
};
