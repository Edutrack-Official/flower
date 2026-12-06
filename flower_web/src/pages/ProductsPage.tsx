import { useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import { api, apiError } from "@/api/client";
import { UNITS, type Product, type Unit } from "@/api/types";
import { Button, Field, IconButton, Input, PageHeader, Pill, Select, Toggle } from "@/components/ui";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import { SearchInput } from "@/components/ui/Toolbar";
import { inr } from "@/lib/format";
import { useApi } from "@/lib/useApi";
import { isBlank, useFormErrors } from "@/lib/validation";

interface ProductList {
  items: Product[];
  categories: string[];
}

/** What is bought and sold, with the default rates new bills start from. */
export function ProductsPage() {
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const { data, error, loading, reload } = useApi<ProductList>("/products", { q, category });
  const [editing, setEditing] = useState<Product | "new" | null>(null);
  const [deleting, setDeleting] = useState<Product | null>(null);

  const margin = (p: Product) => (p.sellingPrice > 0 ? ((p.sellingPrice - p.purchasePrice) / p.sellingPrice) * 100 : 0);

  const columns: Column<Product>[] = [
    {
      key: "name",
      header: "Product",
      cell: (p) => (
        <div className="flex items-center gap-2">
          <span className="font-medium">{p.name}</span>
          {!p.isActive && <Pill>Inactive</Pill>}
        </div>
      ),
    },
    { key: "category", header: "Category", cell: (p) => p.category },
    { key: "unit", header: "Unit", cell: (p) => p.unit },
    { key: "buy", header: "Purchase price", align: "right", cell: (p) => inr(p.purchasePrice) },
    { key: "sell", header: "Selling price", align: "right", cell: (p) => <b>{inr(p.sellingPrice)}</b> },
    {
      key: "margin",
      header: "Margin",
      align: "right",
      cell: (p) => <span className={margin(p) < 0 ? "text-error" : "text-state-offline"}>{margin(p).toFixed(1)}%</span>,
    },
    {
      key: "actions",
      header: "",
      align: "right",
      cell: (p) => (
        <div className="flex justify-end gap-1">
          <IconButton icon="edit" label="Edit" onClick={() => setEditing(p)} />
          <IconButton icon="delete" label="Delete" tone="danger" onClick={() => setDeleting(p)} />
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Products"
        count={data?.items.length}
        subtitle="Default rates for new orders and purchases. Each bill keeps the rate actually used."
        actions={
          <Button icon="add" onClick={() => setEditing("new")}>
            Add product
          </Button>
        }
      />
      <div className="mb-4 flex flex-col sm:flex-row gap-2">
        <SearchInput value={q} onChange={setQ} placeholder="Search products" />
        <div className="sm:w-56">
          <Select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category">
            <option value="">All categories</option>
            {data?.categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </div>
      </div>
      <DataTable
        rows={data?.items}
        loading={loading}
        error={error}
        columns={columns}
        rowKey={(p) => p._id}
        rowClassName={(p) => !p.isActive && "opacity-60"}
        empty={{
          icon: "local_florist",
          title: q || category ? "No products match" : "No products yet",
          description: "Add the flowers and items you trade, with their unit and default prices.",
          action: !q && !category && (
            <Button icon="add" onClick={() => setEditing("new")}>
              Add product
            </Button>
          ),
        }}
        mobile={(p) => (
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-semibold">
                {p.name} {!p.isActive && <Pill>Inactive</Pill>}
              </p>
              <p className="text-helper-text text-on-surface-variant">
                {p.category} · per {p.unit}
              </p>
              <p className="mt-1 text-body-main tabular">
                Buy {inr(p.purchasePrice)} · Sell <b>{inr(p.sellingPrice)}</b>
              </p>
            </div>
            <div className="flex gap-1">
              <IconButton icon="edit" label="Edit" onClick={() => setEditing(p)} />
              <IconButton icon="delete" label="Delete" tone="danger" onClick={() => setDeleting(p)} />
            </div>
          </div>
        )}
      />

      {editing && (
        <ProductForm
          product={editing === "new" ? null : editing}
          categories={data?.categories ?? []}
          onClose={() => setEditing(null)}
          onDone={reload}
        />
      )}
      <ConfirmDialog
        open={!!deleting}
        title="Delete product"
        message={
          <>
            Delete <b>{deleting?.name}</b>? A product already used on an order or purchase cannot be deleted — mark it inactive instead.
          </>
        }
        confirmLabel="Delete"
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          await api.delete(`/products/${deleting!._id}`);
          toast.success("Product deleted");
          reload();
        }}
      />
    </div>
  );
}

type Key = "name" | "category" | "purchasePrice" | "sellingPrice";

const isPrice = (v: string) => /^\d+(\.\d{1,2})?$/.test(v.trim());

function ProductForm({
  product,
  categories,
  onClose,
  onDone,
}: {
  product: Product | null;
  categories: string[];
  onClose: () => void;
  onDone: () => void;
}) {
  const [form, setForm] = useState({
    name: product?.name ?? "",
    category: product?.category ?? "",
    unit: (product?.unit ?? "bundle") as Unit,
    purchasePrice: product ? String(product.purchasePrice) : "",
    sellingPrice: product ? String(product.sellingPrice) : "",
    isActive: product?.isActive ?? true,
  });
  const [busy, setBusy] = useState(false);
  const { errors, validate, clearError } = useFormErrors<Key>();

  const set = (k: Key) => (e: { target: { value: string } }) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    clearError(k);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const valid = validate([
      isBlank(form.name) && (["name", "Product name is required"] as const),
      isBlank(form.category) && (["category", "Category is required"] as const),
      !isPrice(form.purchasePrice) && (["purchasePrice", "Enter a price, e.g. 80 or 80.50"] as const),
      !isPrice(form.sellingPrice) && (["sellingPrice", "Enter a price, e.g. 100 or 99.50"] as const),
    ]);
    if (!valid) return;
    setBusy(true);
    try {
      if (product) await api.put(`/products/${product._id}`, form);
      else await api.post("/products", form);
      toast.success(product ? "Product updated" : "Product added");
      onDone();
      onClose();
    } catch (err) {
      toast.error(apiError(err, "Could not save"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={product ? "Edit product" : "Add product"}
      icon="local_florist"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="product-form" icon="check" loading={busy}>
            Save
          </Button>
        </>
      }
    >
      <form id="product-form" onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Product name" required error={errors.name}>
          <Input autoFocus value={form.name} onChange={set("name")} placeholder="e.g. Red Rose" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Category" required error={errors.category}>
            <Input list="product-categories" value={form.category} onChange={set("category")} placeholder="e.g. Roses" />
          </Field>
          <datalist id="product-categories">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <Field label="Unit" required>
            <Select value={form.unit} onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value as Unit }))}>
              {UNITS.map((u) => (
                <option key={u}>{u}</option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label={`Purchase price / ${form.unit}`} required error={errors.purchasePrice}>
            <Input inputMode="decimal" prefix="₹" value={form.purchasePrice} onChange={set("purchasePrice")} />
          </Field>
          <Field label={`Selling price / ${form.unit}`} required error={errors.sellingPrice}>
            <Input inputMode="decimal" prefix="₹" value={form.sellingPrice} onChange={set("sellingPrice")} />
          </Field>
        </div>
        <Toggle
          checked={form.isActive}
          onChange={(isActive) => setForm((f) => ({ ...f, isActive }))}
          label="Active"
          description="Inactive products stay on old bills but are not offered on new ones."
        />
      </form>
    </Modal>
  );
}
