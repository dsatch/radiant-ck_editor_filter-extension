// Tables with columns that can be dragged to a width, and a caption. What
// CKEditor would change in a table's HTML is put right by tables.js.
import { Plugin, TableColumnResize, TableCaption } from "ckeditor5"
import { RadiusTags } from "radiant_ck_editor_filter/radius_plugin"
import { tablesIn, tablesOut } from "radiant_ck_editor_filter/tables"

export class SiteTables extends Plugin {
  static get requires() { return [TableColumnResize, TableCaption, RadiusTags] }

  init() {
    const { processor } = this.editor.data
    const toView = processor.toView, toData = processor.toData
    processor.toView = (html) => toView.call(processor, tablesIn(html))
    processor.toData = (fragment) => tablesOut(toData.call(processor, fragment))
  }
}
