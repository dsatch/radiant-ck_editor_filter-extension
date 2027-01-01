module RadiantCkEditorFilter
  # What the editor knows of Radius tags, so it can show tags inside tags as an
  # outline in words, and offer only what fits at each place. Each tag is
  # described once, here for Radiant's own (site_tags.rb) and by any extension
  # for its own, in config.to_prepare:
  #
  #   if defined?(RadiantCkEditorFilter) && RadiantCkEditorFilter.respond_to?(:tag)
  #     RadiantCkEditorFilter.tag "group:name", job: :show, in: :group, write: "name"
  #   end
  #
  # The README has the rest. app/javascript/.../outline.js reads them.
  module ExtensionTags
    JOBS = %i[go each if show hide].freeze
    FIELDS = %i[text number menu page pages order name inside].freeze
    OPTIONS = %i[in to write with job_with opposite inside offer fields words].freeze

    def tags = @tags ||= {}

    # Describes a tag, or changes the one with this name. words is where its
    # words are in the locale files.
    def tag(name, job:, words: "site_tags.#{name.tr(':', '_').delete('%{}')}", fields: {}, **more)
      raise ArgumentError, "#{name}: job must be one of #{JOBS.join(', ')}" unless JOBS.include?(job.to_sym)

      unknown = more.keys - OPTIONS
      raise ArgumentError, "#{name}: unknown #{unknown.join(', ')}" if unknown.any?

      fields.each do |key, field|
        raise ArgumentError, "#{name}: #{key} must be one of #{FIELDS.join(', ')}" unless FIELDS.include?(field[:type]&.to_sym)
      end
      tags[name] = { name: name, job: job, write: name, **more, fields: fields, words: words,
                     inside: more[:inside] && Array(more[:inside]) }.compact
    end
  end

  extend ExtensionTags
end
