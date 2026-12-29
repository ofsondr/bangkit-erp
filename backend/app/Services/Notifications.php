<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\DB;

class Notifications
{
    public function notifyOrderSubmitted(object $unit, object $order, User $actor): void
    {
        $recipients = DB::table('users')
            ->where('is_active', true)
            ->where('id', '!=', $actor->id)
            ->where(function ($query) use ($unit): void {
                $query->whereIn('role', ['OWNER', 'SUPERADMIN'])
                    ->orWhere(function ($unitQuery) use ($unit): void {
                        $unitQuery->where('role', 'APPROVER')
                            ->where('business_unit_id', $unit->id);
                    });
            })
            ->pluck('id');

        $this->send(
            $recipients->all(),
            $unit->id,
            'PO_SUBMITTED',
            "PO {$order->po_number} awaiting approval",
            "{$actor->name} submitted {$order->po_number} ({$unit->code}) for approval.",
            'PurchaseOrder',
            $order->id,
        );
    }

    public function notifyOrderDecision(object $unit, object $order, string $decision, ?string $reason, User $actor): void
    {
        if ((int) $order->created_by === (int) $actor->id) {
            return;
        }

        $approved = $decision === 'APPROVED';
        $title = $approved
            ? "PO {$order->po_number} approved"
            : "PO {$order->po_number} rejected";
        $body = $approved
            ? "{$actor->name} approved {$order->po_number} ({$unit->code})."
            : "{$actor->name} rejected {$order->po_number}: ".($reason ?: 'Revision required.');

        $this->send(
            [(int) $order->created_by],
            $unit->id,
            $approved ? 'PO_APPROVED' : 'PO_REJECTED',
            $title,
            mb_substr($body, 0, 395),
            'PurchaseOrder',
            $order->id,
        );
    }

    public function notifyIntercompanyApproved(object $buyerUnit, object $order, int $targetUnitId): void
    {
        $recipients = DB::table('users')
            ->where('is_active', true)
            ->where('business_unit_id', $targetUnitId)
            ->whereIn('role', ['ADMIN_UNIT', 'APPROVER'])
            ->pluck('id');

        $this->send(
            $recipients->all(),
            $targetUnitId,
            'INTERCOMPANY_PO',
            "New intercompany PO {$order->po_number}",
            "{$buyerUnit->name} issued approved intercompany order {$order->po_number}.",
            'IntercompanyOrder',
            $order->id,
        );
    }

    /**
     * @param  array<int, int>  $userIds
     */
    private function send(
        array $userIds,
        ?int $unitId,
        string $type,
        string $title,
        string $body,
        ?string $entityType = null,
        ?int $entityId = null,
    ): void {
        $unique = array_values(array_unique(array_map('intval', $userIds)));
        if ($unique === []) {
            return;
        }

        $now = now();
        $rows = array_map(fn (int $userId): array => [
            'user_id' => $userId,
            'business_unit_id' => $unitId,
            'type' => $type,
            'title' => mb_substr($title, 0, 150),
            'body' => mb_substr($body, 0, 400),
            'entity_type' => $entityType,
            'entity_id' => $entityId,
            'created_at' => $now,
        ], $unique);

        DB::table('erp_notifications')->insert($rows);
    }
}
