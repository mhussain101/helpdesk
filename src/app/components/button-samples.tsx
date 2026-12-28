"use client";
// The "Buttons" part of /components (#224): each look in each state, in all its sizes. Pressing one does nothing here.
import type { ReactNode } from "react";
import { Button, ButtonLink, SubmitButton } from "@/components/ui";
import { ComponentSamples, Sample, SampleSection } from "./samples";

const NORMAL = "Normal · point at it for Mouse over, hold it down for Pressed, press Tab for Keyboard focus";
const states = [
  { caption: NORMAL, state: {} },
  { caption: "Busy", state: { busy: true } },
  { caption: "Unavailable", state: { unavailable: true } },
];
const sizes = [
  { size: "page", height: "50 px" },
  { size: "field", height: "44 px" },
  { size: "app", height: "40 px" },
  { size: "small", height: "36 px" },
  { size: "row", height: "32 px" },
] as const;
const pills = [
  { look: "primary", label: "Save changes", busyLabel: "Saving" },
  { look: "outline", label: "Restore", busyLabel: "Restoring" },
  { look: "danger", label: "Delete", busyLabel: "Deleting" },
] as const;

export function ButtonSamples() {
  return (
    <SampleSection title="Buttons">
      {pills.map(({ look, label, busyLabel }) => (
        <ComponentSamples key={look} name={`Button look="${look}"`}>
          {states.map(({ caption, state }) => (
            <Sample key={caption} caption={caption} wide>
              <Row>
                {sizes.map(({ size, height }) => (
                  <Sized key={size} height={height}>
                    <Button look={look} size={size} busyLabel={busyLabel} {...state}>
                      {label}
                    </Button>
                  </Sized>
                ))}
              </Row>
            </Sample>
          ))}
        </ComponentSamples>
      ))}
      <ComponentSamples name={'Button look="text"'}>
        {states.map(({ caption, state }) => (
          <Sample key={caption} caption={caption} wide>
            <Row>
              <Sized height="36 px">
                <Button look="text" busyLabel="Cancelling" {...state}>
                  Cancel
                </Button>
              </Sized>
            </Row>
          </Sample>
        ))}
      </ComponentSamples>
      <ComponentSamples name="SubmitButton">
        {states.map(({ caption, state }) => (
          <Sample key={caption} caption={caption} wide>
            <div className="flex flex-col gap-4 md:flex-row md:items-end">
              {[false, true].map((inApp) => (
                <Sized key={String(inApp)} height={inApp ? "40 px" : "50 px"} wide={!inApp}>
                  <SubmitButton inApp={inApp} pending={Boolean(state.busy)} waiting={state.unavailable} busyLabel="Saving">
                    Save changes
                  </SubmitButton>
                </Sized>
              ))}
            </div>
          </Sample>
        ))}
      </ComponentSamples>
      <ComponentSamples name="ButtonLink">
        <Sample caption={NORMAL} wide>
          {(["primary", "outline"] as const).map((look) => (
            <Row key={look}>
              {sizes.map(({ size, height }) => (
                <Sized key={size} height={height}>
                  <ButtonLink href="#ButtonLink" look={look} size={size}>
                    Open ticket
                  </ButtonLink>
                </Sized>
              ))}
            </Row>
          ))}
        </Sample>
      </ComponentSamples>
    </SampleSection>
  );
}

const Row = ({ children }: { children: ReactNode }) => <div className="flex flex-wrap items-end gap-4">{children}</div>;

/** A button with its height on a computer under it. */
function Sized({ height, wide = false, children }: { height: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={`flex flex-col gap-1.5 ${wide ? "w-full max-w-80" : ""}`}>
      {children}
      <p className="text-center text-[13px] text-muted">{height}</p>
    </div>
  );
}
