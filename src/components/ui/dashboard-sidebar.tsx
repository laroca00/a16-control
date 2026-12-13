import type { ElementType, ReactNode } from "react";
import { cn } from "@/lib/utils";

export type NavItemData = {
  id: string;
  title: string;
  icon: ElementType;
  /** A live reading at the right end of the row, such as the fan speed. */
  meta?: string;
};

export type NavGroupData = {
  heading?: string;
  items: NavItemData[];
};

function NavItem({
  item,
  active,
  collapsed,
  onSelect,
}: {
  item: NavItemData;
  active: boolean;
  collapsed: boolean;
  onSelect: (id: string) => void;
}) {
  const Icon = item.icon;
  return (
    <button
      type="button"
      aria-current={active ? "page" : undefined}
      title={collapsed ? item.title : undefined}
      onClick={() => onSelect(item.id)}
      className={cn(
        "group relative flex h-10 w-full shrink-0 cursor-pointer items-center gap-2.5 rounded-lg px-1.5 text-left text-[13px] whitespace-nowrap transition-colors select-none",
        active
          ? "bg-sidebar-accent font-medium text-foreground"
          : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
      )}
    >
      {/* A gilt notch marks the open page, also in the icon rail. */}
      <span
        aria-hidden="true"
        className={cn("absolute top-2.5 bottom-2.5 -left-3 w-[3px] rounded-r-full bg-primary transition-opacity", active ? "opacity-100" : "opacity-0")}
      />
      <span
        className={cn(
          "grid size-7 shrink-0 place-items-center rounded-md transition-colors",
          active ? "bg-primary/15 text-primary" : "bg-secondary/70 text-muted-foreground group-hover:text-foreground",
        )}
      >
        <Icon aria-hidden="true" strokeWidth={1.75} className="size-4" />
      </span>
      {/* The label stays for screen readers while the rail shows icons only. */}
      <span className={cn("min-w-0 flex-1 truncate", collapsed && "sr-only")}>{item.title}</span>
      {item.meta && !collapsed && (
        <span aria-hidden="true" className="shrink-0 font-mono text-[11px] font-normal text-muted-foreground tabular-nums">
          {item.meta}
        </span>
      )}
    </button>
  );
}

export function SidebarNav({
  groups,
  bottomItems = [],
  activeId,
  onSelect,
  header,
  footer,
  collapsed = false,
  className,
}: {
  groups: NavGroupData[];
  bottomItems?: NavItemData[];
  activeId: string;
  onSelect: (id: string) => void;
  /** Drawn above the navigation, in place of a workspace switcher. */
  header?: ReactNode;
  /** Drawn above the bottom items while the sidebar is wide. */
  footer?: ReactNode;
  /** Narrows the sidebar to a rail of icons. */
  collapsed?: boolean;
  className?: string;
}) {
  return (
    <aside
      data-collapsed={collapsed || undefined}
      className={cn(
        "flex h-full shrink-0 flex-col overflow-hidden border-r border-sidebar-border bg-sidebar p-3 transition-[width] duration-200",
        collapsed ? "w-[64px]" : "w-[248px]",
        className,
      )}
    >
      {header}
      <nav className="flex flex-1 flex-col gap-5 overflow-x-hidden overflow-y-auto [scrollbar-width:none]">
        {groups.map((group, i) => (
          <div key={group.heading ?? i} className="flex flex-col gap-0.5">
            {group.heading && !collapsed && (
              <span className="mb-1 px-2 text-[11px] whitespace-nowrap text-muted-foreground/70">{group.heading}</span>
            )}
            {group.items.map((item) => (
              <NavItem key={item.id} item={item} active={activeId === item.id} collapsed={collapsed} onSelect={onSelect} />
            ))}
          </div>
        ))}
      </nav>
      {footer && !collapsed && <div className="mt-auto pb-3">{footer}</div>}
      {bottomItems.length > 0 && (
        <div className={cn("flex flex-col gap-0.5 border-t border-sidebar-border pt-3", !(footer && !collapsed) && "mt-auto")}>
          {bottomItems.map((item) => (
            <NavItem key={item.id} item={item} active={activeId === item.id} collapsed={collapsed} onSelect={onSelect} />
          ))}
        </div>
      )}
    </aside>
  );
}
