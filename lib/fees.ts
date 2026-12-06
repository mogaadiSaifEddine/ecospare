/** Fee configuration. Defaults come from the business spec; admins can override them (Setting "fees"). */
export type FeeSettings = {
  commissionPct: number; // seller commission, % of item price
  commissionMinTnd: number; // minimum commission
  protectionPct: number; // buyer protection fee, % of item price
  protectionFixedTnd: number; // + fixed amount
  shippingTnd: number; // flat courier shipping
  codMaxTnd: number; // cash on delivery only strictly below this item price
  releaseHours: number; // buyer confirmation window after delivery
  newSellerHoldHours: number; // extra payout hold for new sellers
  newSellerSalesThreshold: number; // "new" = fewer than this many completed sales
};

export const DEFAULT_FEES: FeeSettings = {
  commissionPct: 7,
  commissionMinTnd: 3,
  protectionPct: 2,
  protectionFixedTnd: 1,
  shippingTnd: 8,
  codMaxTnd: 150,
  releaseHours: 72,
  newSellerHoldHours: 48,
  newSellerSalesThreshold: 3,
};
