"use client";
// "Files" and "Send files" on the page of an upload link (#506, docs/DESIGN.md "The upload link").
import { unstable_rethrow } from "next/navigation";
import { useActionState, useState } from "react";
import { FilesField } from "@/components/files-field";
import { Form } from "@/components/form";
import { Icon, upArrowIcon } from "@/components/icon";
import { SubmitButton } from "@/components/ui";
import { FILES_NOT_UPLOADED } from "@/features/files/file-rules";
import { postFiles } from "@/features/files/post-file";
import { sendFilesAction, startSendingAction, type SendFilesState } from "@/features/upload-links/actions";
import { UPLOAD_LINK_FILES_HELP, uploadLinkFileErrors } from "@/features/upload-links/upload-link-words";

export function SendFilesForm({ token }: { token: string }) {
  const [files, setFiles] = useState<File[]>([]);
  // Nothing is uploaded until the server has said where to. Then they go straight to the file store, and the second call sends them.
  async function send(): Promise<SendFilesState> {
    const failed = { errors: [FILES_NOT_UPLOADED] };
    try {
      const { uploads, errors } = await startSendingAction(token, files.map(({ name, size }) => ({ name, size })));
      if (!uploads) return { errors };
      if (!(await postFiles(uploads.targets, files))) return failed;
      return await sendFilesAction(token, uploads.pass);
    } catch (error) {
      // Sent, or full: the next page opens by a throw. Else the connection went: the files stay for another try.
      unstable_rethrow(error);
      return failed;
    }
  }
  const [state, formAction, pending] = useActionState(send, { errors: [] });

  return (
    <Form action={formAction} answer={state} className="mt-5 flex flex-col gap-4.5">
      <FilesField label="Files" hint={UPLOAD_LINK_FILES_HELP} errorsOf={uploadLinkFileErrors} files={files} errors={state.errors} answer={state} sending={pending} onChange={setFiles} />
      <SubmitButton pending={pending} busyLabel="Sending files">
        <span className="inline-flex items-center gap-2">
          <Icon path={upArrowIcon} className="size-4.5" />
          Send files
        </span>
      </SubmitButton>
    </Form>
  );
}
