<?php

namespace App\Services;

class ItemClassification
{
    public const SALES_GOODS = 'SALES_GOODS';

    public const RAW_MATERIAL = 'RAW_MATERIAL';

    public const SERVICE = 'SERVICE';

    public const CONSUMABLE = 'CONSUMABLE';

    public const OTHER = 'OTHER';

    public const TYPES = [
        self::SALES_GOODS,
        self::RAW_MATERIAL,
        self::SERVICE,
        self::CONSUMABLE,
        self::OTHER,
    ];

    public static function defaultTypeForCategory(?string $category): string
    {
        return match ($category) {
            'FEED', 'DOC', 'OVK', 'PACKAGING' => self::RAW_MATERIAL,
            'LOGISTICS' => self::SERVICE,
            'LIVE_BIRD', 'SBB_SBL' => self::SALES_GOODS,
            default => self::OTHER,
        };
    }

    public static function isSellableType(string $itemType): bool
    {
        return $itemType === self::SALES_GOODS;
    }

    /**
     * @return array{item_type: string, is_sellable: bool, is_purchasable: bool}
     */
    public static function resolve(?string $itemType, ?string $category, ?bool $isPurchasable = null): array
    {
        $resolvedType = in_array($itemType, self::TYPES, true)
            ? $itemType
            : self::defaultTypeForCategory($category);

        return [
            'item_type' => $resolvedType,
            'is_sellable' => self::isSellableType($resolvedType),
            'is_purchasable' => $isPurchasable ?? true,
        ];
    }
}
