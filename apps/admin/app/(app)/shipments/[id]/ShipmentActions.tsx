"use client";

import { ConfirmButton } from "@/components/ConfirmButton";
import { deleteShipment, reverseShipment } from "../actions";

export function ShipmentActions({ id, received }: { id: string; received: boolean }) {
  return received ? (
    <ConfirmButton label="Reverse" confirmLabel="Reverse: take the stock back out" action={() => reverseShipment(id)} />
  ) : (
    <ConfirmButton label="Delete shipment" confirmLabel="Delete shipment" action={() => deleteShipment(id)} />
  );
}
