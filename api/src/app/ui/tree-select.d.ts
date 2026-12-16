import { type SelectField, type SelectFieldOpts, type SelectItem } from "@internal/workbench-elements";
/** 弹层里的那张列表单独铺着用（预制块「分类列表」field-controls/category-list.ts）。 */
export { mountSelectTree, type SelectTree, type SelectItem as TreeSelectItem } from "@internal/workbench-elements";
export declare function createTreeSelectField(opts: Omit<SelectFieldOpts, "onOpenChange"> & {
    readonly className?: string;
    items(): SelectItem[];
}): SelectField;
