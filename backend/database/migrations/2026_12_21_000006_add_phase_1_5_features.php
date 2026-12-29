<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('purchase_orders', function (Blueprint $table) {
            $table->text('rejection_reason')->nullable()->after('notes');
        });

        Schema::table('payments', function (Blueprint $table) {
            $table->boolean('is_advance')->default(false)->after('reference_no');
        });

        Schema::create('erp_notifications', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('business_unit_id')->nullable()->constrained()->nullOnDelete();
            $table->string('type', 50);
            $table->string('title', 150);
            $table->string('body', 400);
            $table->string('entity_type', 50)->nullable();
            $table->unsignedBigInteger('entity_id')->nullable();
            $table->timestamp('read_at')->nullable();
            $table->timestamp('created_at');
            $table->index(['user_id', 'read_at', 'created_at'], 'erp_notif_user_read_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('erp_notifications');

        Schema::table('payments', function (Blueprint $table) {
            $table->dropColumn('is_advance');
        });

        Schema::table('purchase_orders', function (Blueprint $table) {
            $table->dropColumn('rejection_reason');
        });
    }
};
