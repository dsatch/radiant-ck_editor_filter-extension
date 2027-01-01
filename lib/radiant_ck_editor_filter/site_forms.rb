module RadiantCkEditorFilter
  # What the editor's "Add from the site" menu needs to know of the site:
  # which of the tags its forms can use there are, as some come from other
  # extensions, the names of the snippets, and the forms other extensions have
  # added (ExtensionForms), with the lists they choose from.
  module SiteForms
    TAGS = %w[snippet related_pages:each truncated assets:first if_member].freeze

    module_function

    # The page permissions extension keeps some users from adding Radius
    # tags, so they get neither the menu nor the button for code.
    def for_editor(user)
      return { limited: true } if ::Page.method_defined?(:editable_by_reader?) && !(user.admin? || user.designer?)

      { words: I18n.t("radiant_ck_editor_filter.site_forms"), tags: tags, snippets: snippets, **extensions }
    end

    # Those whose tags the site has, unless there's nothing to choose from in
    # a list. A frame for some people chooses from the groups too.
    def extensions
      forms = RadiantCkEditorFilter.forms.values.select { |form| form[:needs].all? { ::Page.method_defined?("tag:#{_1}") } }
      used = forms.flat_map { |form| form[:fields].values.filter_map { _1[:list]&.to_s } } + ["groups"]
      lists = RadiantCkEditorFilter.lists.slice(*used).transform_values(&:call)
      forms.reject! { |form| form[:fields].values.any? { _1[:list] && !_1[:blank] && lists[_1[:list].to_s].blank? } }
      { extensions: forms.map { _1.except(:needs).merge(words: words(_1)) }, lists: lists }
    end

    # In English where a form hasn't been put in the site's language.
    def words(form)
      found = [nil, :en].lazy.map { I18n.t(form[:words], locale: _1 || I18n.locale, default: nil) }.find { _1.is_a?(Hash) }
      { name: form[:name].humanize, about: "" }.merge(found || {})
    end

    def tags = TAGS.select { ::Page.method_defined?("tag:#{_1}") }

    # A name with a quote mark in it can't be written in a tag.
    def snippets
      return [] unless defined?(::Snippet) && ::Snippet.respond_to?(:pluck)

      ::Snippet.order(:name).pluck(:name).reject { _1.match?(/["<>]/) }
    end
  end
end
