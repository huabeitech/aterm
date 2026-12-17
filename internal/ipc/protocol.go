// Package ipc contains only the local wire contract. Never serialize service.Host.
package ipc

type Config struct {
	Enabled bool `json:"enabled"`
}

type Request struct {
	Target        string
	ID            bool
	Search, Group string
	Batch         bool
	Password      string
	Passphrases   map[string]string
}

type Host struct {
	ID           string `json:"id"`
	Name         string `json:"name"`
	Alias        string `json:"alias"`
	Address      string `json:"address"`
	Port         int    `json:"port"`
	User         string `json:"user"`
	Group        string `json:"group"`
	Remark       string `json:"remark"`
	AuthType     string `json:"authType"`
	IdentityName string `json:"identityName,omitempty"`
	JumpHost     string `json:"jumpHost,omitempty"`
}

type Result struct {
	Hosts    []Host   `json:"hosts,omitempty"`
	Args     []string `json:"args,omitempty"`
	Error    string   `json:"error,omitempty"`
	Identity string   `json:"identity,omitempty"`
	Label    string   `json:"label,omitempty"`
	Unlocked bool     `json:"unlocked"`
	Version  string   `json:"version,omitempty"`
}
