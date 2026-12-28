import type { Metadata } from "next";
import { Suspense } from "react";
import {
  addProductAction,
  addStockAction,
  cancelOrderAction,
  claimAction,
  editProductAction,
  handOverAction,
  refundOrderAction,
  removeProductAction,
  startSaleAction,
  takeStockAction,
} from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { ActivityList } from "@/components/activity";
import { FilterGrid } from "@/components/filter-grid";
import { ItemPhoto } from "@/components/item-photo";
import { AutoRefresh, Counter } from "@/components/live";
import { NumberInput } from "@/components/number-input";
import { PhotoInput } from "@/components/photo-input";
import { Tabs } from "@/components/tabs";
import { Todo } from "@/components/todo";
import {
  Badge,
  Empty,
  Field,
  Figure,
  Loading,
  PageTitle,
  PdfLink,
  Section,
  Select,
  Table,
} from "@/components/ui";
import { listActivity } from "@/lib/activity";
import { coinBalance, hasRefunds, isRefunded } from "@/lib/chain";
import { syncClaims } from "@/lib/chain-claims";
import { countClaimedSales, listClaimable, MAX_SALES, refusalReasons } from "@/lib/claims";
import { getDb } from "@/lib/db";
import { CATEGORIES, LOW_ITEMS, listOrders, listProducts, stockLabel, syncRefunds } from "@/lib/shop";
import { requireRole } from "@/lib/viewer";

export const metadata: Metadata = { title: "Medical store | ThraCoin" };

const stockForm = "flex flex-wrap items-center gap-2";
const smallInput = "w-32 rounded-xl border border-stone-300 bg-white py-2";

export default function StorePage() {
  return (
    <Suspense fallback={<Loading />}>
      <Dashboard />
    </Suspense>
  );
}

async function Dashboard() {
  const { org, wallet } = await requireRole("store");
  const db = await getDb();
  await syncRefunds(db, { storeId: org.id }, isRefunded);
  const [balance, allClaims, products, orders, activity] = await Promise.all([
    coinBalance(wallet),
    syncClaims(db),
    listProducts(db, org.id),
    listOrders(db, { storeId: org.id }),
    listActivity(db, wallet),
  ]);
  // After syncClaims, so that a claim that was just sent is not offered again.
  const [toClaim, claimedSales, reasons, canRefund] = await Promise.all([
    listClaimable(db, org.id),
    countClaimedSales(db),
    refusalReasons(db),
    hasRefunds(),
  ]);
  const claimTotal = toClaim.reduce((sum, sale) => sum + sale.total, 0);
  const handOver = orders.filter((order) => order.status === "paid").length;
  const low = products.filter((product) => product.stock < LOW_ITEMS).length;
  const sold = products.reduce((sum, product) => sum + product.sold, 0);
  const claims = allClaims.filter((claim) => claim.store === wallet);
  const owed = claims.reduce((sum, claim) => sum + (claim.paid || claim.refused ? 0 : claim.amount), 0);

  return (
    <>
      <AutoRefresh />
      <PageTitle title={org.name} detail={`Medical store in ${org.city}`} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Figure icon="shop" tab="items" label="Items sold" value={<Counter value={sold} />} />
        <Figure icon="coin" tab="money" label="Coins received from donors" value={<Counter value={balance} unit=" THRA" />} />
        <Figure icon="ministry" tab="money" label="Claimed, waiting for payment" value={<Counter value={owed} unit=" THRA" />} />
      </div>
      <Todo
        tasks={[
          { count: handOver, text: handOver === 1 ? "paid order to hand over" : "paid orders to hand over", tab: "sell", urgent: true },
          { count: toClaim.length, text: `${toClaim.length === 1 ? "sale" : "sales"} you can claim money for: ${claimTotal} THRA`, tab: "money" },
          { count: low, text: `${low === 1 ? "item is" : "items are"} low or out of stock`, tab: "items" },
        ]}
      />
      <Tabs
        tabs={[
          {
            id: "sell",
            label: "Sell",
            count: handOver,
            content: (
              <>
      <Section title="Sell to a donor">
        {products.some((product) => product.stock > 0) ? (
          <ActionForm action={startSaleAction} submitLabel="Ask donor to pay">
            <Field
              label="Donor’s shop code"
              name="shopCode"
              inputMode="numeric"
              pattern="[0-9༠-༩]{6}"
              title="The 6 digits on the donor’s page"
              maxLength={6}
              required
            />
            <Select label="Item" name="productId" required>
              {products
                .filter((product) => product.stock > 0)
                .map(({ id, name, price, stock }) => (
                  <option key={id} value={id}>{name} · {price} THRA · {stock} left</option>
                ))}
            </Select>
            <Field label="Quantity" name="quantity" type="number" max={999999999} defaultValue={1} required />
          </ActionForm>
        ) : (
          <Empty>You have no items in stock. Add them under “Items”.</Empty>
        )}
      </Section>
      <Section
        title="Sales with ThraCoin"
        detail="This updates by itself. Give the items only when it says “Paid”."
      >
        {orders.length === 0 ? (
          <Empty>No sales yet.</Empty>
        ) : (
          <Table headings={["Order", "Donor code", "Item", "Quantity", "Total", "Date", "Status"]}>
            {orders.map((order) => (
              <tr key={order.id}>
                <td>#{order.id}</td>
                <td>{order.shopCode}</td>
                <td>{order.item}</td>
                <td>{order.quantity}</td>
                <td className="whitespace-nowrap">{order.total} THRA</td>
                <td className="whitespace-nowrap">{order.orderedOn}</td>
                <td>
                  {order.status === "collected" && <Badge tone="plain">Handed over</Badge>}
                  {order.status === "refunded" && <Badge tone="plain">Refunded</Badge>}
                  {order.status === "pending" && (
                    <div className="flex items-center gap-3">
                      <Badge tone="wait">Not paid</Badge>
                      <ActionForm
                        action={cancelOrderAction.bind(null, order.id)}
                        submitLabel="Cancel"
                        confirmText="Cancel this unpaid order and put the items back in stock?"
                        className=""
                        quiet
                      />
                    </div>
                  )}
                  {order.status === "paid" && (
                    <ActionForm
                      action={handOverAction.bind(null, order.id)}
                      submitLabel="Hand over"
                      className="flex items-center gap-3"
                      quiet
                    >
                      <Badge tone="good">Paid</Badge>
                    </ActionForm>
                  )}
                  {canRefund && order.refundable && (
                    <details className="mt-2">
                      <summary className="text-sm font-medium text-blood-700">Refund</summary>
                      <ActionForm
                        action={refundOrderAction.bind(null, order.id)}
                        submitLabel={`Give back ${order.total} THRA`}
                        className="mt-2 grid gap-2"
                        quiet
                      >
                        <Select label="The items" name="items" required>
                          <option value="stock">Go back in stock</option>
                          <option value="lost">Are missing or damaged</option>
                        </Select>
                      </ActionForm>
                    </details>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Section>
              </>
            ),
          },
          {
            id: "items",
            label: "Items",
            content: (
              <>
      <Section title="Add an item" detail="Donors see it at once." fold={products.length > 0}>
        <ActionForm action={addProductAction} submitLabel="Add item">
          <Field label="Item name" name="name" required maxLength={100} />
          <Select label="Type" name="category" required>
            {CATEGORIES.map((category) => <option key={category}>{category}</option>)}
          </Select>
          <Field label="Price (THRA)" name="price" type="number" min={1} max={999999999} required />
          <Field label="Quantity in stock" name="stock" type="number" min={1} max={999999999} required />
          <PhotoInput label="Photo (optional)" />
        </ActionForm>
      </Section>
      <Section title="Your items">
        {products.length === 0 ? (
          <Empty>No items yet. Add your first one above.</Empty>
        ) : (
          <FilterGrid
            switchLabel="Low or out of stock"
            items={products.map((product) => ({
              id: product.id,
              text: product.name,
              category: product.category,
              match: product.stock < LOW_ITEMS,
              card: (
                <>
                <ItemPhoto item={product} />
                <div className="grid gap-4 p-4 text-sm">
                  <div>
                    <h3 className="text-base font-semibold">{product.name}</h3>
                    <p className="text-stone-600">{product.category}</p>
                    <p className="mt-2 text-lg font-semibold">{product.price} THRA</p>
                    <p className={product.stock < LOW_ITEMS ? "font-medium text-blood-700" : ""}>
                      {stockLabel(product.stock)}
                    </p>
                    <p>
                      Sold: {product.sold}
                      {product.soldInStore > 0 && ` (${product.soldInStore} without ThraCoin)`}
                    </p>
                  </div>
                  <ActionForm
                    action={addStockAction.bind(null, product.id)}
                    submitLabel="Add stock"
                    className={stockForm}
                    quiet
                  >
                    <NumberInput
                      name="quantity"
                      aria-label={`Add stock of ${product.name}`}
                      placeholder="0"
                      required
                      className={smallInput}
                    />
                  </ActionForm>
                  <ActionForm
                    action={takeStockAction.bind(null, product.id)}
                    submitLabel="Remove stock"
                    className={stockForm}
                    quiet
                  >
                    <NumberInput
                      name="quantity"
                      aria-label={`Remove stock of ${product.name}`}
                      placeholder="0"
                      max={product.stock}
                      required
                      className={smallInput}
                    />
                    <select
                      name="reason"
                      aria-label="Reason"
                      className="rounded-xl border border-stone-300 bg-white px-2 py-2"
                    >
                      <option value="sold">Sold in shop</option>
                      <option value="other">Damaged or other</option>
                    </select>
                  </ActionForm>
                  <details>
                    <summary className="cursor-pointer underline">Edit price or photo</summary>
                    <ActionForm
                      action={editProductAction.bind(null, product.id)}
                      submitLabel="Save"
                      className="mt-3 grid gap-3"
                    >
                      <Field
                        key={product.price}
                        label="Price (THRA)"
                        name="price"
                        type="number"
                        max={999999999}
                        defaultValue={product.price}
                        required
                      />
                      <PhotoInput label="New photo (optional)" />
                    </ActionForm>
                    <div className="mt-4">
                      <ActionForm
                        action={removeProductAction.bind(null, product.id)}
                        submitLabel="Stop selling this item"
                        confirmText={`Stop selling ${product.name}? Existing orders are kept.`}
                        className=""
                        quiet
                      />
                    </div>
                  </details>
                </div>
                </>
              ),
            }))}
          />
        )}
        <p className="mt-4 text-sm text-stone-600">
          Donors see these items with their price and stock. Stock goes down by itself when you use
          “Sell to a donor”. Use “Remove stock” only for
          other sales, damage or corrections.
        </p>
      </Section>
              </>
            ),
          },
          {
            id: "money",
            label: "Get paid",
            content: (
              <>
      <Section title="Claim money from the ministry">
        {toClaim.length === 0 ? (
          <Empty>Nothing to claim. Sales appear here after the donor pays and you hand over the items.</Empty>
        ) : (
          <>
            <Table headings={["Order", "Paid", "Handed over", "Donor code", "Item", "Quantity", "Total"]}>
              {toClaim.map((sale) => (
                <tr key={sale.id}>
                  <td>#{sale.id}</td>
                  <td className="whitespace-nowrap">{sale.paidOn}</td>
                  <td className="whitespace-nowrap">{sale.handedOverOn}</td>
                  <td>{sale.shopCode}</td>
                  <td>{sale.item}</td>
                  <td>{sale.quantity}</td>
                  <td className="whitespace-nowrap">{sale.total} THRA</td>
                </tr>
              ))}
            </Table>
            <p className="my-4 text-sm text-stone-600">
              The ministry gets a PDF with these sales and checks it before paying you.
              {toClaim.length === MAX_SALES && ` One claim has at most ${MAX_SALES} sales. Claim the rest after this one.`}
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <ActionForm
                action={claimAction}
                submitLabel={`Claim ${claimTotal} THRA`}
                className=""
              />
              <PdfLink id="preview">Preview PDF</PdfLink>
            </div>
          </>
        )}
        {handOver > 0 && (
          <p className="mt-4 text-sm text-stone-600">
            Paid orders that you have not handed over yet are not included.
          </p>
        )}
      </Section>
      <Section
        title="Your claims"
        detail={
          claims.some(({ refused }) => refused)
            ? "When a claim is refused, you get its coins back. Correct the problem, for example with a refund, then claim again."
            : undefined
        }
      >
        {claims.length === 0 ? (
          <Empty>None yet.</Empty>
        ) : (
          <Table headings={["Claim", "Amount", "Proof", "Status"]}>
            {claims.map(({ id, amount, paid, refused }) => (
              <tr key={id}>
                <td>#{id}</td>
                <td>{amount} THRA</td>
                <td>{claimedSales.has(id) ? <PdfLink id={id}>Open PDF</PdfLink> : "No sales list"}</td>
                <td>
                  {paid ? (
                    <Badge tone="good">Paid</Badge>
                  ) : refused ? (
                    <>
                      <Badge tone="bad">Refused</Badge>
                      <p className="mt-1 max-w-xs text-sm">{reasons.get(id) ?? "Ask the ministry why."}</p>
                    </>
                  ) : (
                    <Badge tone="wait">Waiting</Badge>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Section>
              </>
            ),
          },
          { id: "activity", label: "Blockchain", content: <ActivityList activity={activity} /> },
        ]}
      />
    </>
  );
}
