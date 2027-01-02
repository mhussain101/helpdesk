"use client";
// "Sign out" under Profile's cards (#528). In a file of its own because Button works only in the browser's code.
import { Form } from "@/components/form";
import { Button } from "@/components/ui";
import { signOutCustomerAction } from "@/features/customer-logins/actions";

export function SignOut() {
  return (
    <Form action={signOutCustomerAction} answer="no-refusals" className="mt-5">
      <Button type="submit" look="text">
        Sign out
      </Button>
    </Form>
  );
}
