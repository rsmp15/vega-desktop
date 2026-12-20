import {OptionGroup} from "./OptionGroup";
import { useId, type ComponentProps } from "react";
import { AlertDialog } from "@heroui/react/alert-dialog";
import { Button } from "@heroui/react/button";
import { ConfirmActionDialog } from "../extensions/ConfirmActionDialog";
import { settingsStorage } from "../../lib/storage";
import "./DownloadDeleteDialog.css";

type Props = Pick<ComponentProps<typeof ConfirmActionDialog>,
  "open" | "onOpenChange" | "title" | "description" | "confirmLabel" |
  "focusKeyPrefix" | "onConfirm" | "restoreFocusKey"> & {files?: string[]};

export function DownloadDeleteDialog(props: Props) {
  const descriptionId = useId();

  // Keep the spatial-navigation confirmation for TV remotes.
  if (settingsStorage.isTvModeEnabled()) {
    return <ConfirmActionDialog {...props} />;
  }

  return (
    <AlertDialog.Backdrop
      className="download-delete-backdrop"
      isOpen={props.open}
      onOpenChange={props.onOpenChange}
      isKeyboardDismissDisabled={false}
    >
      <AlertDialog.Container placement="center">
        <AlertDialog.Dialog className="download-delete-dialog" aria-describedby={descriptionId}>
          <AlertDialog.CloseTrigger aria-label="Close confirmation" onPress={() => props.onOpenChange(false)} />
          <AlertDialog.Header>
            <AlertDialog.Icon status="danger" aria-hidden="true" />
            <AlertDialog.Heading>{props.title}</AlertDialog.Heading>
          </AlertDialog.Header>
          <AlertDialog.Body>
            <p id={descriptionId}>{props.description} This cannot be undone.</p>
            {!!props.files?.length && <OptionGroup title={`Files to delete (${props.files.length})`}>
              <ul className="delete-file-list">{props.files.map((file,index)=><li key={index}>{file}</li>)}</ul>
            </OptionGroup>}
          </AlertDialog.Body>
          <AlertDialog.Footer>
            <Button autoFocus variant="tertiary" onPress={() => props.onOpenChange(false)}>Cancel</Button>
            <Button variant="danger" onPress={props.onConfirm}>{props.confirmLabel}</Button>
          </AlertDialog.Footer>
        </AlertDialog.Dialog>
      </AlertDialog.Container>
    </AlertDialog.Backdrop>
  );
}
