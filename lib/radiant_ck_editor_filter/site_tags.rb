module RadiantCkEditorFilter
  # Radiant's own tags, described for the outline (ExtensionTags).
  module SiteTags
    WORDS = "radiant_ck_editor_filter.site_tags".freeze
    DATES = ["%-d %B %Y", "%B %Y", "%Y", "%d/%m/%Y"].freeze
    LINKS = { words: { type: :inside } }.freeze

    module_function

    def add(editor = RadiantCkEditorFilter)
      editor.list("snippets") { SiteForms.snippets.map { [_1, _1] } }
      add = ->(name, **given) { editor.tag(name, **{ words: "#{WORDS}.#{name.tr(':', '_')}", **given }) }
      goes(add)
      loops(add)
      tests(add)
      shows(add)
    end

    def goes(add)
      order = { order: { type: :order, start: "published_at desc" } }
      add.("find", job: :go, to: :page, fields: { id: { type: :page, required: true, instead: %w[path url] } })
      add.("parent", job: :go, in: :page, to: :page)
      add.("children:first", job: :go, in: :page, to: :page, fields: order)
      add.("children:last", job: :go, in: :page, to: :page, fields: order)
      add.("next", job: :go, in: :page, to: :page, fields: { by: by })
      add.("previous", job: :go, in: :page, to: :page, fields: { by: by })
      add.("page", job: :go, in: :page, to: :page)
      add.("related_pages", job: :go, in: :page, to: :pages)
      add.("aggregate", job: :go, to: :pages, with: "each", job_with: :each,
                        fields: { ids: { type: :pages, required: true, instead: %w[paths urls] } })
    end

    def loops(add)
      listed = { order: { type: :order, start: "published_at desc" }, limit: { type: :number } }
      add.("children:each", job: :each, in: :page, to: :page, fields: listed)
      add.("grandchildren:each", job: :each, in: :page, to: :page, fields: listed)
      add.("aggregate:each", job: :each, in: :pages, to: :page, write: "each", inside: "aggregate", fields: { order: { type: :order } })
      add.("aggregate:children:each", job: :each, in: :pages, to: :page, write: "children:each", inside: "aggregate", fields: listed)
      add.("related_pages:each", job: :each, in: :pages, to: :page, write: "each", inside: "related_pages")
    end

    # Each has an unless_ tag for when it isn't so.
    def tests(add)
      date = { than: { type: :text, required: true, start: "today" } }
      part = { part: { type: :text, required: true, start: "body" } }
      test = ->(name, **given) { add.(name, job: :if, in: :page, opposite: true, **given) }
      test.("if_children")
      test.("if_grandchildren")
      test.("if_content", fields: part)
      test.("if_date_later", fields: date)
      test.("if_date_earlier", fields: date)
      test.("if_self")
      test.("if_ancestor_or_self")
      test.("if_parent")
      test.("if_id", fields: { in: { type: :pages, required: true, join: ", " } })
      test.("if_path", fields: { matches: { type: :text, required: true, start: "^/" } })
      %w[children grandchildren].each do |which|
        test.("#{which}:each:if_first", write: "if_first", inside: "#{which}:each", words: "#{WORDS}.if_first")
        test.("#{which}:each:if_last", write: "if_last", inside: "#{which}:each", words: "#{WORDS}.if_last")
      end
      add.("hide", job: :hide)
    end

    def shows(add)
      show = ->(name, **given) { add.(name, job: :show, in: :page, **given) }
      show.("link", fields: LINKS)
      show.("title")
      show.("breadcrumb")
      show.("date", fields: { format: { type: :menu, options: DATES, start: DATES.first } })
      show.("truncated", with: "content",
                         fields: { words: { type: :number, start: 30 }, part: { type: :text, of: :with } })
      show.("content", fields: { part: { type: :text } })
      show.("author")
      show.("path")
      show.("url", offer: false) # Radiant has replaced it with r:path
      show.("snippet", fields: { name: { type: :menu, list: "snippets", required: true } })
    end

    def by = { type: :menu, options: %w[position published_at title], start: "position" }
  end
end
