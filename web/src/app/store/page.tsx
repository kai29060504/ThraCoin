import type { Metadata } from "next";
import { Suspense } from "react";
import {
  addProductAction,
  addStockAction,
  cancelOrderAction,
  claimAction,
  editProductAction,
  handOverAction,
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
import { Badge, Field, Figure, Loading, PageTitle, Section, Select, Table } from "@/components/ui";
import { listActivity } from "@/lib/activity";
import { coinBalance, listClaims } from "@/lib/chain";
import { getDb } from "@/lib/db";
import { CATEGORIES, LOW_ITEMS, listOrders, listProducts, stockLabel } from "@/lib/shop";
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
  const [balance, allClaims, products, orders, activity] = await Promise.all([
    coinBalance(wallet),
    listClaims(),
    listProducts(db, org.id),
    listOrders(db, { storeId: org.id }),
    listActivity(db, wallet),
  ]);
  const sold = products.reduce((sum, product) => sum + product.sold, 0);
  const claims = allClaims.filter((claim) => claim.store === wallet);
  const owed = claims.reduce((sum, claim) => sum + (claim.paid ? 0 : claim.amount), 0);

  return (
    <>
      <AutoRefresh />
      <PageTitle title={org.name} detail={org.city} />
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Figure label="Items sold" value={<Counter value={sold} />} />
        <Figure label="Coins received from donors" value={<Counter value={balance} unit=" THRA" />} />
        <Figure label="Claimed, waiting for payment" value={<Counter value={owed} unit=" THRA" />} />
      </dl>
      <Tabs
        tabs={[
          {
            id: "sell",
            label: "Sell",
            count: orders.filter((order) => order.status === "paid").length,
            content: (
              <>
      <Section title="Sell to a donor">
        {products.some((product) => product.stock > 0) ? (
          <ActionForm action={startSaleAction} submitLabel="Ask donor to pay">
            <Field
              label="Donor’s shop code"
              name="shopCode"
              inputMode="numeric"
              pattern="[0-9]{6}"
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
          <p>You have no items in stock.</p>
        )}
      </Section>
      <Section title="Sales with ThraCoin">
        <p className="mb-3 text-sm text-stone-600">
          This updates by itself. Give the items only when it says “Paid”.
        </p>
        {orders.length === 0 ? (
          <p>No sales yet.</p>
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
      <Section title="Your items">
        {products.length === 0 ? (
          <p>No items yet. Add your first one below.</p>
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
      <Section title="Add an item">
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
              </>
            ),
          },
          {
            id: "money",
            label: "Get paid",
            content: (
              <>
      <Section title="Claim money from the ministry">
        {balance === 0 ? (
          <p>No coins to claim. They appear here after a donor pays you.</p>
        ) : (
          <ActionForm action={claimAction} submitLabel="Claim">
            <Field
              label="Amount (THRA)"
              name="amount"
              type="number"
              min={1}
              max={balance}
              defaultValue={balance}
              key={balance}
              required
            />
          </ActionForm>
        )}
      </Section>
      <Section title="Your claims">
        {claims.length === 0 ? (
          <p>None yet.</p>
        ) : (
          <Table headings={["Claim", "Amount", "Status"]}>
            {claims.map(({ id, amount, paid }) => (
              <tr key={id}>
                <td>#{id}</td>
                <td>{amount} THRA</td>
                <td>{paid ? <Badge tone="good">Paid</Badge> : <Badge tone="wait">Waiting</Badge>}</td>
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
