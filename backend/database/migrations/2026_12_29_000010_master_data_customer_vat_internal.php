<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('vendors', function (Blueprint $table) {
            $table->boolean('is_pkp')->default(false)->after('npwp');
            $table->string('default_tax_code', 20)->nullable()->after('is_pkp');
        });

        Schema::table('customers', function (Blueprint $table) {
            $table->string('code', 30)->nullable()->after('business_unit_id');
            $table->string('npwp', 30)->nullable()->after('name');
            $table->boolean('is_pkp')->default(false)->after('npwp');
            $table->string('default_tax_code', 20)->nullable()->after('is_pkp');
            $table->string('phone', 30)->nullable()->after('default_tax_code');
            $table->text('address')->nullable()->after('phone');
            $table->boolean('is_internal')->default(false)->after('address');
            $table->boolean('is_active')->default(true)->after('linked_business_unit_id');
            $table->unique(['business_unit_id', 'code'], 'customers_unit_code_unique');
        });

        Schema::table('business_units', function (Blueprint $table) {
            $table->boolean('is_pkp')->default(true)->after('npwp');
            $table->string('default_tax_code', 20)->nullable()->after('is_pkp');
        });

        Schema::table('users', function (Blueprint $table) {
            $table->boolean('is_internal')->default(true)->after('role');
        });

        // Backfill existing internal records so flags stay consistent with relations.
        DB::table('customers')
            ->whereNotNull('linked_business_unit_id')
            ->update(['is_internal' => true]);

        DB::table('vendors')
            ->where('is_internal', true)
            ->whereNotNull('npwp')
            ->where('npwp', '!=', '')
            ->update(['is_pkp' => true]);
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn('is_internal');
        });

        Schema::table('business_units', function (Blueprint $table) {
            $table->dropColumn(['is_pkp', 'default_tax_code']);
        });

        Schema::table('customers', function (Blueprint $table) {
            $table->dropUnique('customers_unit_code_unique');
            $table->dropColumn([
                'code',
                'npwp',
                'is_pkp',
                'default_tax_code',
                'phone',
                'address',
                'is_internal',
                'is_active',
            ]);
        });

        Schema::table('vendors', function (Blueprint $table) {
            $table->dropColumn(['is_pkp', 'default_tax_code']);
        });
    }
};
