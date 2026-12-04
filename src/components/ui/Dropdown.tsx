import { ReactNode } from 'react';
import { Menu, MenuButton, MenuItem, MenuItems, MenuSeparator } from '@headlessui/react';
import { cn } from './cn';

export interface DropdownItem {
  label: ReactNode;
  icon?: ReactNode;
  onSelect: () => void;
  /** Red text, for actions such as delete. */
  danger?: boolean;
  disabled?: boolean;
  /** Draws a separator line above this item. */
  separated?: boolean;
}

interface DropdownProps {
  /** The trigger's content, e.g. an avatar or a "⋯" icon. */
  trigger: ReactNode;
  /** Accessible name of the trigger when it has no text. */
  label?: string;
  items: DropdownItem[];
  align?: 'start' | 'end';
  /** Opens above the trigger (for menus at the bottom of the screen). */
  placement?: 'bottom' | 'top';
  /** Non-interactive content above the items, e.g. the signed-in user. */
  header?: ReactNode;
  triggerClassName?: string;
}

/** A menu of actions (Headless UI Menu): arrow keys, type-ahead, Escape. */
export const Dropdown = ({ trigger, label, items, align = 'end', placement = 'bottom', header, triggerClassName }: DropdownProps) => (
  <Menu>
    <MenuButton
      aria-label={label}
      className={cn(
        'inline-flex items-center justify-center rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-600',
        triggerClassName ?? 'p-2 text-neutral-600 hover:bg-neutral-100'
      )}
    >
      {trigger}
    </MenuButton>
    <MenuItems
      anchor={`${placement} ${align}`}
      className="z-50 min-w-[12rem] rounded-xl border border-neutral-100 bg-white p-1 shadow-lg focus:outline-none [--anchor-gap:4px]"
    >
      {header && <div className="border-b border-neutral-100 px-3 pb-2 pt-1.5">{header}</div>}
      {items.map((item, i) => (
        <div key={i}>
          {item.separated && <MenuSeparator className="my-1 h-px bg-neutral-100" />}
          <MenuItem disabled={item.disabled}>
            <button
              type="button"
              onClick={item.onSelect}
              className={cn(
                'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm data-[focus]:bg-neutral-100 data-[disabled]:opacity-50',
                item.danger ? 'text-danger-700' : 'text-neutral-700'
              )}
            >
              {item.icon && <span aria-hidden="true" className="inline-flex text-neutral-400">{item.icon}</span>}
              {item.label}
            </button>
          </MenuItem>
        </div>
      ))}
    </MenuItems>
  </Menu>
);
