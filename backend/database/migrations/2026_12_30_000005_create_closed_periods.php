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
            $table->primary(['business_unit_id', 'period']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('closed_periods');
    }
};
