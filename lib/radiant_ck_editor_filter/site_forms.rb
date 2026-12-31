module RadiantCkEditorFilter
  # What the editor's "Add from the site" menu needs to know of the site:
  # which of the tags its forms can use there are, as some come from other
  # extensions, and the names of the snippets.
  module SiteForms
    TAGS = %w[snippet related_pages:each truncated assets:first].freeze

    module_function

    # The page permissions extension keeps some users from adding Radius
    # tags, so they get neither the menu nor the button for code.
    def for_editor(user)
      return { limited: true } if ::Page.method_defined?(:editable_by_reader?) && !(user.admin? || user.designer?)

      { words: I18n.t("radiant_ck_editor_filter.site_forms"), tags: tags, snippets: snippets }
    end

    def tags = TAGS.select { ::Page.method_defined?("tag:#{_1}") }

    # A name with a quote mark in it can't be written in a tag.
    def snippets
      return [] unless defined?(::Snippet) && ::Snippet.respond_to?(:pluck)

      ::Snippet.order(:name).pluck(:name).reject { _1.match?(/["<>]/) }
    end
  end
end
