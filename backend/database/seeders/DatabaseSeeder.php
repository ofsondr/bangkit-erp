<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    /**
     * Seed the local demo database with consistent Bangkit ERP data.
     */
    public function run(): void
    {
        $this->call(RichDemoSeeder::class);
    }
}
