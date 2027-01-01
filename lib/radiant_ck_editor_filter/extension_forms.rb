module RadiantCkEditorFilter
  # The forms and lists other extensions add to "Add from the site". What a
  # form is made of is in the README, and app/javascript/.../extension_forms.js
  # writes and reads its code.
  #
  # An extension gives them when Rails prepares, in config.to_prepare, only if
  # this one is installed:
  #
  #   if defined?(RadiantCkEditorFilter) && RadiantCkEditorFilter.respond_to?(:form)
  #     RadiantCkEditorFilter.form "latest_topics", needs: "forum:topics:latest",
  #       fields: { number: { type: :number, start: 5 } },
  #       code: %(<r:forum:topics:latest limit="%{number}" />)
  #   end
  module ExtensionForms
    GROUPS = %i[people files extensions].freeze
    TYPES = %i[choice menu ticks number].freeze

    def forms = @forms ||= {}
    def lists = @lists ||= {}

    # Adds a form, or changes the one with this name. words is where its words
    # are in the locale files.
    def form(name, code:, fields: {}, group: :extensions, needs: [], words: "site_forms.#{name}", **more)
      raise ArgumentError, "#{name}: group must be one of #{GROUPS.join(', ')}" unless GROUPS.include?(group.to_sym)

      unknown = more.keys - %i[block here warn]
      raise ArgumentError, "#{name}: unknown #{unknown.join(', ')}" if unknown.any?

      fields.each do |key, field|
        raise ArgumentError, "#{name}: #{key} must be one of #{TYPES.join(', ')}" unless TYPES.include?(field[:type]&.to_sym)
      end
      forms[name.to_s] = { name: name.to_s, group: group, code: code, fields: fields, needs: Array(needs), words: words, **more }
    end

    # Adds a list for forms to choose from. The block gives it afresh each time
    # a page is edited, as [value, label] or [value, label, depth] for a tree.
    def list(name, &block)
      lists[name.to_s] = block
    end
  end

  extend ExtensionForms
end
