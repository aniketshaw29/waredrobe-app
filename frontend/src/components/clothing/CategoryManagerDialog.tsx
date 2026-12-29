import { useState } from "react";
import { Loader2, Plus, Tag, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { api } from "@/services/api";
import type { Category } from "@/types";

interface CategoryManagerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: Category[];
  onChanged: () => Promise<void> | void;
}

export function CategoryManagerDialog({ open, onOpenChange, categories, onChanged }: CategoryManagerDialogProps) {
  const [newCategory, setNewCategory] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [subInputFor, setSubInputFor] = useState<number | null>(null);
  const [subName, setSubName] = useState("");

  const run = async (key: string, action: () => Promise<unknown>, successMessage: string) => {
    setBusy(key);
    try {
      await action();
      await onChanged();
      toast.success(successMessage);
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Something went wrong");
      return false;
    } finally {
      setBusy(null);
    }
  };

  const handleAddCategory = async () => {
    const name = newCategory.trim();
    if (!name) return;
    const ok = await run("add-category", () => api.createCategory(name), `Category “${name}” added`);
    if (ok) setNewCategory("");
  };

  const handleAddSubcategory = async (category: Category) => {
    const name = subName.trim();
    if (!name) return;
    const ok = await run(`add-sub-${category.id}`, () => api.createSubcategory(category.id, name), `“${name}” added to ${category.name}`);
    if (ok) {
      setSubName("");
      setSubInputFor(null);
    }
  };

  const handleDelete = async (category: Category) => {
    await run(`del-${category.id}`, () => api.deleteCategory(category.id), `“${category.name}” removed`);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Categories &amp; subcategories</DialogTitle>
          <DialogDescription>
            Built-in categories stay fixed. Add your own to match your wardrobe — custom ones can be removed when unused.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-2 rounded-lg border bg-secondary/40 p-3 sm:flex-row">
          <Input
            value={newCategory}
            onChange={(event) => setNewCategory(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void handleAddCategory();
              }
            }}
            placeholder="New main category (e.g. Ethnic Wear)"
            maxLength={80}
            aria-label="New main category name"
          />
          <Button
            type="button"
            onClick={() => void handleAddCategory()}
            disabled={!newCategory.trim() || busy === "add-category"}
            className="shrink-0"
          >
            {busy === "add-category" ? <Loader2 className="animate-spin" /> : <Plus />}
            Add category
          </Button>
        </div>

        <div className="max-h-[46vh] space-y-4 overflow-y-auto pr-1">
          {categories.map((category) => (
            <div key={category.id} className="rounded-lg border p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Tag className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="text-sm font-semibold">{category.name}</span>
                  {category.is_custom ? (
                    <Badge variant="secondary" className="text-[10px]">
                      Custom
                    </Badge>
                  ) : null}
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs"
                    onClick={() => {
                      setSubInputFor(subInputFor === category.id ? null : category.id);
                      setSubName("");
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Subcategory
                  </Button>
                  {category.is_custom ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="iconSm"
                      aria-label={`Delete ${category.name}`}
                      className="text-muted-foreground hover:text-destructive"
                      disabled={busy === `del-${category.id}`}
                      onClick={() => void handleDelete(category)}
                    >
                      {busy === `del-${category.id}` ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                    </Button>
                  ) : null}
                </div>
              </div>

              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {category.children.map((sub) => (
                  <span
                    key={sub.id}
                    className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-2.5 py-1 text-xs text-foreground/85"
                  >
                    {sub.name}
                    {sub.is_custom ? (
                      <button
                        type="button"
                        aria-label={`Delete ${sub.name}`}
                        disabled={busy === `del-${sub.id}`}
                        onClick={() =>
                          void run(`del-${sub.id}`, () => api.deleteCategory(sub.id), `“${sub.name}” removed`)
                        }
                        className="rounded-full p-0.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-destructive"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    ) : null}
                  </span>
                ))}
                {category.children.length === 0 ? (
                  <span className="text-xs italic text-muted-foreground">No subcategories yet</span>
                ) : null}
              </div>

              {subInputFor === category.id ? (
                <div className="mt-3 flex gap-2">
                  <Input
                    autoFocus
                    value={subName}
                    onChange={(event) => setSubName(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        void handleAddSubcategory(category);
                      }
                    }}
                    placeholder={`New subcategory under ${category.name}`}
                    maxLength={80}
                    className="h-9 text-sm"
                    aria-label={`New subcategory under ${category.name}`}
                  />
                  <Button
                    type="button"
                    size="sm"
                    className="h-9"
                    disabled={!subName.trim() || busy === `add-sub-${category.id}`}
                    onClick={() => void handleAddSubcategory(category)}
                  >
                    {busy === `add-sub-${category.id}` ? <Loader2 className="animate-spin" /> : <Plus />}
                    Add
                  </Button>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
