/**
 * 移动端底部抽屉与桌面端弹窗的统一封装（自动兼容思源 3.9.0+ 与旧版宿主，不污染全局 `siyuan` 类型声明）。
 */
import * as siyuan from "siyuan";
import type {Dialog} from "siyuan";

/** 思源 3.9.0-rc.1+ 移动端底部抽屉参数（与宿主 `MobileSheetOptions` 对齐）。 */
export interface MobileSheetOptions {
    [key: string]: unknown;
}

export type SheetDialogOptions = ConstructorParameters<typeof Dialog>[0] & {
    mobileSheet?: MobileSheetOptions;
};

export interface SheetConfirmOptions {
    title: string;
    text: string;
    confirm?: (dialog?: Dialog) => boolean | void | Promise<boolean | void>;
    cancel?: (dialog: Dialog) => void;
    isDelete?: boolean;
    confirmLabel?: string;
    mobileSheet?: boolean | MobileSheetOptions;
}

type ModernSiyuanExports = typeof siyuan & {
    openMobileSheetDialog?: (options: SheetDialogOptions) => Dialog;
    confirm: ((options: SheetConfirmOptions) => void) & typeof siyuan.confirm;
};

const modernSiyuan = siyuan as unknown as ModernSiyuanExports;

const hostExportsMobileSheet = (): boolean => typeof modernSiyuan.openMobileSheetDialog === "function";

/** 打开一个弹窗：新版宿主移动端走底部抽屉，桌面端与旧版宿主走普通弹窗。 */
export const openSheetDialog = (options: SheetDialogOptions): Dialog => {
    if (hostExportsMobileSheet() && modernSiyuan.openMobileSheetDialog) {
        return modernSiyuan.openMobileSheetDialog(options);
    }
    return new siyuan.Dialog(options);
};

/** 打开一个确认框：新版宿主移动端走底部抽屉，旧版宿主回退位置参数调用。 */
export const showSheetConfirm = (options: SheetConfirmOptions): void => {
    if (hostExportsMobileSheet()) {
        const {mobileSheet = true, ...rest} = options;
        modernSiyuan.confirm({...rest, mobileSheet});
        return;
    }
    siyuan.confirm(options.title, options.text, options.confirm, options.cancel, options.isDelete);
};
