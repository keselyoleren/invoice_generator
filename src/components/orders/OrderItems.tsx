/** The products of an order in one line: "2× Keychain Zoa, 1× Hippers Zoa". */
const OrderItems = ({ items }: { items: { description: string; quantity: number }[] }) => (
  <span className="block text-xs text-neutral-500">{items.map(i => `${i.quantity}× ${i.description}`).join(', ')}</span>
);

export default OrderItems;
