import { redirect } from "next/navigation";

/**
 * Legacy payment-gateway return URL. There is no online gateway any more
 * (orders are paid by bank transfer and confirmed by an admin), so nothing
 * links here; the old page claimed "payment successful" without checking
 * anything. Its query carried only a gateway payment id, never an order id,
 * so every hit goes to the customer's orders list.
 */
export default function CheckoutCompletePage(): never {
  redirect("/orders");
}
