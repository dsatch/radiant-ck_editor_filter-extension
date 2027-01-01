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
      return { limited: true } if limited?(user)

      { words: I18n.t("radiant_ck_editor_filter.site_forms"), tags: tags, snippets: snippets, **extensions, outline: outline }
    end

    def limited?(user) = ::Page.method_defined?(:editable_by_reader?) && !(user.admin? || user.designer?)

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

    # The tags the site has that are described (ExtensionTags), the lists they
    # choose from, and the names of the tags that end as they do, which is what
    # a tag's short name could mean. Some of a site's tags, such as its
    # officers', come from its settings, so a page is asked for them.
    def outline
      names = ::Page.new.tags.map(&:to_s).uniq
      described = RadiantCkEditorFilter.tags.values.select { |tag| defined_in?(names, tag[:name]) }
      described = described.partition { _1[:words].start_with?(SiteTags::WORDS) }.flatten(1) # Radiant's own first
      lists = RadiantCkEditorFilter.lists.slice(*described.flat_map { |tag| tag[:fields].values.filter_map { _1[:list]&.to_s } })
      endings = described.to_set { _1[:name].split(":").last }
      { kinds: described.map { |tag| tag.merge(words: words(tag), fields: tag[:fields].transform_values { |field| worded(field) }) },
        lists: lists.transform_values(&:call),
        names: names.select { |name| endings.include?(name.split(":").last.sub("unless_", "if_")) } }
    end

    def worded(field) = field[:options].is_a?(Array) ? field.merge(options: field[:options].index_with(&:itself)) : field

    def defined_in?(names, name)
      return names.include?(name) unless name.include?("%{")

      pattern = /\A#{name.split(/%\{\w+\}/, -1).map { Regexp.escape(_1) }.join("[^:]+")}\z/
      names.any? { _1.match?(pattern) }
    end

    def tags = TAGS.select { ::Page.method_defined?("tag:#{_1}") }

    # A name with a quote mark in it can't be written in a tag.
    def snippets
      return [] unless defined?(::Snippet) && ::Snippet.respond_to?(:pluck)

      ::Snippet.order(:name).pluck(:name).reject { _1.match?(/["<>]/) }
    end
  end
end
