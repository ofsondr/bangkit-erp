<?php

use App\Http\Controllers\CustomerPurchaseOrderController;
use App\Http\Controllers\DocumentPdfController;
use App\Http\Controllers\InventoryController;
use App\Http\Controllers\MasterDataController;
use App\Http\Controllers\MonitoringController;
use App\Http\Controllers\NotificationController;
use App\Http\Controllers\ProcurementController;
use App\Http\Controllers\SalesController;
use App\Http\Controllers\SessionController;
use App\Http\Middleware\ActiveUser;
use App\Http\Middleware\BusinessUnitContext;
use App\Http\Middleware\IdempotencyKey;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Illuminate\Validation\Rule;

Route::post('leads', function (Request $request) {
    $data = $request->validate([
        'name' => ['required', 'string', 'max:150'],
        'company' => ['nullable', 'string', 'max:150'],
        'email' => ['required', 'email', 'max:150'],
        'phone' => ['nullable', 'string', 'max:30'],
        'product' => ['required', Rule::in(['LIVE_BIRD', 'SBB', 'SBL', 'OTHER'])],
        'message' => ['required', 'string', 'max:4000'],
    ]);

    DB::table('leads')->insert([...$data, 'created_at' => now(), 'updated_at' => now()]);

    return response()->json(['message' => 'Your inquiry has been received.'], 201);
})->middleware('throttle:5,1');

Route::middleware('web')->group(function (): void {
    Route::get('csrf', [SessionController::class, 'csrf']);
    Route::post('session', [SessionController::class, 'store'])->middleware('throttle:10,1');

    Route::middleware(['auth', ActiveUser::class, IdempotencyKey::class])->group(function (): void {
        Route::get('session', [SessionController::class, 'show']);
        Route::delete('session', [SessionController::class, 'destroy']);

        Route::get('dashboard/ap-aging', [MonitoringController::class, 'aging']);
        Route::get('dashboard/ap-aging/export', [MonitoringController::class, 'exportAging']);
        Route::get('dashboard/owner', [MonitoringController::class, 'owner']);
        Route::get('dashboard/summary', [MonitoringController::class, 'summary']);
        Route::get('dashboard/pending-approvals', [MonitoringController::class, 'pendingApprovals']);

        Route::get('legacy-purchase-orders', [MonitoringController::class, 'archive']);
        Route::get('legacy-purchase-orders/template', [MonitoringController::class, 'archiveTemplate']);
        Route::post('legacy-purchase-orders/import', [MonitoringController::class, 'importArchive']);
        Route::get('leads', [MonitoringController::class, 'leads']);

        Route::get('notifications', [NotificationController::class, 'index']);
        Route::post('notifications/read-all', [NotificationController::class, 'markAllRead']);
        Route::post('notifications/{notification}/read', [NotificationController::class, 'markRead'])->whereNumber('notification');

        Route::get('business-units/{businessUnit}/logo', [MasterDataController::class, 'unitLogo'])->whereNumber('businessUnit');

        Route::prefix('admin')->controller(MasterDataController::class)->group(function (): void {
            Route::get('customers', 'customers');
            Route::post('customers', 'storeCustomer')->name('admin.customers.store');
            Route::put('customers/{customer}', 'updateCustomer')->name('admin.customers.update')->whereNumber('customer');

            Route::get('vendors', 'vendors');
            Route::post('vendors', 'storeVendor')->name('admin.vendors.store');
            Route::put('vendors/{vendor}', 'updateVendor')->name('admin.vendors.update')->whereNumber('vendor');

            Route::get('items', 'items');
            Route::post('items', 'storeItem')->name('admin.items.store');
            Route::put('items/{item}', 'updateItem')->name('admin.items.update')->whereNumber('item');

            Route::get('payment-terms', 'paymentTerms');
            Route::post('payment-terms', 'storePaymentTerm')->name('admin.terms.store');
            Route::put('payment-terms/{term}', 'updatePaymentTerm')->name('admin.terms.update')->whereNumber('term');

            Route::get('business-units', 'businessUnits');
            Route::post('business-units/{businessUnit}', 'updateBusinessUnit')->name('admin.units.update')->whereNumber('businessUnit');

            Route::get('users', 'users');
            Route::post('users', 'storeUser')->name('admin.users.store');
            Route::put('users/{user}', 'updateUser')->name('admin.users.update')->whereNumber('user');
        });

        Route::middleware(BusinessUnitContext::class)->controller(InventoryController::class)->group(function (): void {
            Route::get('inventory/balances', 'balances');
            Route::get('inventory/movements', 'movements');
            Route::get('inventory/analytics', 'analytics');
            Route::post('inventory/transfers', 'transfer');
            Route::get('inventory/adjustments', 'adjustments');
            Route::post('inventory/adjustments', 'storeAdjustment');
            Route::post('inventory/adjustments/{adjustment}/transition', 'transitionAdjustment')->whereNumber('adjustment');
            Route::get('inventory/reservations', 'reservations');
            Route::post('inventory/reservations', 'storeReservation');
            Route::post('inventory/reservations/{reservation}/release', 'releaseReservation')->whereNumber('reservation');
            Route::post('inventory/reservations/{reservation}/fulfill', 'fulfillReservation')->whereNumber('reservation');
            Route::get('closing/report', 'closing');
            Route::post('closing/periods', 'closePeriod');
            Route::get('audit-logs', 'auditLogs');
        });

        Route::middleware(BusinessUnitContext::class)->prefix('customer-purchase-orders')->controller(CustomerPurchaseOrderController::class)->group(function (): void {
            Route::get('/', 'index');
            Route::get('{id}', 'show')->whereNumber('id');
            Route::post('/', 'store')->name('customer-po');
            Route::post('{id}/{action}', 'transition')->whereNumber('id')->whereIn('action', ['validate', 'reject', 'convert'])->name('customer-po-transition');
        });

        Route::get('{kind}/{id}/pdf', DocumentPdfController::class)
            ->middleware(BusinessUnitContext::class)
            ->whereIn('kind', ['purchase-orders', 'sales-orders', 'invoices', 'sales-invoices', 'sales-credit-notes'])
            ->whereNumber('id')->name('document-pdf');

        Route::middleware(BusinessUnitContext::class)->controller(SalesController::class)->group(function (): void {
            foreach (['customers', 'sales_orders', 'shipments', 'sales_returns', 'sales_invoices', 'sales_credit_notes', 'payment_receipts'] as $table) {
                Route::get(str_replace('_', '-', $table), 'index')->name($table);
            }
            Route::get('sales-orders/{id}', 'order')->whereNumber('id');
            Route::get('dashboard/ar-aging', 'aging');
            Route::post('customers', 'store')->name('customer');
            Route::post('sales-orders', 'store')->name('order');
            Route::post('intercompany-inbox/{id}/sales-order', 'store')->name('convert')->whereNumber('id');
            Route::post('sales-orders/{id}/shipments', 'store')->name('ship')->whereNumber('id');
            Route::post('shipments/{id}/returns', 'store')->name('sale-return')->whereNumber('id');
            Route::post('shipments/{id}/sales-invoices', 'store')->name('invoice')->whereNumber('id');
            Route::post('sales-invoices/{id}/receipts', 'store')->name('receipt')->whereNumber('id');
        });

        Route::middleware(BusinessUnitContext::class)->controller(ProcurementController::class)->group(function (): void {
            Route::get('master-data', 'masterData');
            Route::get('purchase-requests', 'requests');
            Route::post('purchase-requests', 'storeRequest')->name('requests.store');
            Route::get('purchase-requests/{purchaseRequest}', 'showRequest')->whereNumber('purchaseRequest');
            Route::post('purchase-requests/{purchaseRequest}/transition', 'transitionRequest')->name('requests.transition')->whereNumber('purchaseRequest');
            Route::get('purchase-orders', 'orders');
            Route::get('purchase-orders/export', 'exportOrders');
            Route::post('purchase-orders', 'storeOrder')->name('orders.store');
            Route::get('purchase-orders/{order}', 'showOrder')->whereNumber('order');
            Route::put('purchase-orders/{order}', 'updateOrder')->name('orders.update')->whereNumber('order');
            Route::post('purchase-orders/{order}/transition', 'transitionOrder')->name('orders.transition')->whereNumber('order');
            Route::get('intercompany-inbox', 'inbox');
            Route::get('intercompany-inbox/{order}', 'showInbox')->whereNumber('order');
            Route::post('purchase-orders/{order}/goods-receipts', 'storeReceipt')->name('receipts.store')->whereNumber('order');
            Route::post('purchase-orders/{order}/invoices', 'storeInvoice')->name('invoices.store')->whereNumber('order');
            Route::post('invoices/{invoice}/payments', 'storePayment')->name('payments.store')->whereNumber('invoice');
            Route::get('invoices/{invoice}/attachment', 'invoiceAttachment')->whereNumber('invoice');
            Route::get('payments/{payment}/proof', 'paymentProof')->whereNumber('payment');
        });
    });
});
